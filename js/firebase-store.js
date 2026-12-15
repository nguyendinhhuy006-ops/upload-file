import { changeBooking, changeIncident, changeRoomBlock, newIncident, slotKey, validateBooking } from "./model.js";
import { equipmentThumbnail } from "./equipment-image.js";
import { accessFromRole, canBook, canOperate, committed, createLoan, hasAccess, transitionLoan, validateEquipmentChange } from "./operations.js";

export async function createFirebaseStore(config) {
  const thumbnails = !config.storageBucket && config.equipmentThumbnails === true;
  const [appSdk, authSdk, dbSdk, storageSdk] = await Promise.all([
    import("https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js"),
    import("https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js"),
    import("https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js"),
    config.storageBucket ? import("https://www.gstatic.com/firebasejs/11.10.0/firebase-storage.js") : null,
  ]);
  const app = appSdk.initializeApp(config);
  const auth = authSdk.getAuth(app);
  auth.languageCode = "vi";
  const db = dbSdk.getFirestore(app);
  const storage = storageSdk?.getStorage(app);
  const { addDoc, collection, doc, getDoc, onSnapshot, query, runTransaction, setDoc, updateDoc, where, writeBatch } = dbSdk;
  const state = { rooms: [], equipment: [], bookings: [], slots: {}, blocks: {}, incidents: [], loans: [], profiles: [], roles: [], user: null, loading: true };
  const ref = (name, id) => doc(db, name, id);
  const imageCache = new Map();
  const campusSources = ["rooms", "equipment", "bookingSlots", "bookings", "incidents", "loans"];
  const snapshotRows = snapshot => snapshot.docs.map(record => {
    const data = { ...record.data(), id: record.id };
    // Existing history keeps its original Firestore fields. Remove the import label in the UI.
    if (!/^demo-(booking|loan|incident)-\d+$/.test(record.id)) return data;
    for (const key of ["equipmentName", "purpose", "description"]) {
      if (typeof data[key] === "string") data[key] = data[key].replaceAll(" (Demo)", "");
    }
    if (data.equipmentCode?.startsWith("DEMO-")) data.equipmentCode = data.equipmentCode.slice(5);
    if (data.ownerName === "Demo") data.ownerName = "Quản trị viên";
    if (data.review?.note === "Demo") data.review.note = "";
    return data;
  });
  const fields = record => {
    const { id, ...data } = record;
    return data;
  };

  function requireUser() {
    if (!hasAccess(state.user)) throw new Error("Cần tài khoản đã được cấp quyền để thực hiện thao tác.");
    return state.user;
  }

  async function saveCatalog(name, record, image) {
    return runTransaction(db, async transaction => {
      const recordRef = ref(name, record.id);
      const codeRef = ref("catalogCodes", `${name}_${record.code}`);
      const old = await transaction.get(recordRef);
      const claim = await transaction.get(codeRef);
      if (claim.exists() && claim.data().recordId !== record.id) throw new Error("Mã này đã tồn tại.");
      const previous = old.data();
      if (previous && previous.code !== record.code) transaction.delete(ref("catalogCodes", `${name}_${previous.code}`));
      const data = fields(record);
      if (name === "equipment") {
        validateEquipmentChange(record, previous);
        if (previous) {
          data.reserved = previous.reserved || 0;
          data.onLoan = previous.onLoan || 0;
          if (previous.lastLoanId) data.lastLoanId = previous.lastLoanId;
        }
        data.imageVersion = previous?.imageVersion || "";
        if (image?.data) {
          data.imagePath = "";
          data.imageUrl = "";
          data.imageVersion = image.version;
          transaction.set(ref("equipmentImages", record.id), image);
        } else if (image?.path) {
          data.imageVersion = "";
          if (previous?.imageVersion) transaction.delete(ref("equipmentImages", record.id));
        } else {
          data.imagePath = previous?.imagePath || "";
          data.imageUrl = previous?.imageUrl || "";
        }
      }
      transaction.set(codeRef, { recordId: record.id });
      transaction.set(recordRef, data);
      return previous?.imagePath;
    });
  }

  async function removeImage(path) {
    if (path && storage) await storageSdk.deleteObject(storageSdk.ref(storage, path)).catch(console.warn);
  }

  return {
    mode: "firebase",
    supportsImages: Boolean(storage) || thumbnails,
    compressesImages: thumbnails,
    subscribe(listen) {
      let stopRole = () => {};
      let stopData = [];
      let version = 0;
      const emit = () => listen({ ...state });
      const fail = error => {
        state.error = error;
        state.loading = false;
        emit();
      };
      const stopAllData = () => {
        stopData.forEach(stop => stop());
        stopData = [];
        version++;
        imageCache.clear();
        Object.assign(state, { rooms: [], equipment: [], bookings: [], incidents: [], loans: [], profiles: [], roles: [], slots: {}, blocks: {}, error: null });
      };
      const stopAuth = authSdk.onAuthStateChanged(auth, account => {
        stopRole();
        stopAllData();
        state.user = null;
        state.loading = Boolean(account);
        emit();
        if (!account) return;
        stopRole = onSnapshot(ref("roles", account.uid), { includeMetadataChanges: true }, role => {
          if (auth.currentUser?.uid !== account.uid || role.metadata.fromCache) return;
          stopAllData();
          const generation = version;
          const access = accessFromRole(role.data());
          state.user = {
            uid: account.uid, email: account.email, name: account.displayName || account.email.split("@")[0], ...access,
          };
          const type = access.role;
          const sources = hasAccess(state.user) ? [...campusSources, "profiles"] : ["profiles"];
          if (type === "admin") sources.push("roles");
          state.loading = true;
          emit();
          const loaded = new Set();
          stopData = sources.map(name => {
            const source = collection(db, name);
            const scoped = (name === "bookings" && type !== "admin") || (["incidents", "loans"].includes(name) && !canOperate(state.user));
            const ownProfile = name === "profiles" && type !== "admin";
            const selection = ownProfile ? ref("profiles", account.uid) : scoped ? query(source, where("ownerId", "==", account.uid)) : source;
            return onSnapshot(selection, snapshot => {
              if (version !== generation) return;
              const rows = ownProfile ? (snapshot.exists() ? [{ ...snapshot.data(), id: snapshot.id }] : []) : snapshotRows(snapshot);
              if (name === "bookingSlots") {
                state.slots = Object.fromEntries(rows.map(row => [row.id, row.slots]));
                state.blocks = Object.fromEntries(rows.map(row => [row.id, row.blocks || {}]));
              } else {
                state[name] = rows;
              }
              if (name === "profiles") state.user.name = rows.find(profile => profile.id === account.uid)?.name || state.user.name;
              loaded.add(name);
              state.loading = !state.error && loaded.size !== sources.length;
              emit();
            }, error => { if (version === generation) fail(error); });
          });
        }, fail);
      }, fail);
      emit();
      return () => {
        stopAuth();
        stopRole();
        stopAllData();
      };
    },
    signIn(email, password) {
      return authSdk.signInWithEmailAndPassword(auth, email, password);
    },
    async createAccount(email, profile, role, bookingAllowed) {
      if (state.user?.role !== "admin") throw new Error("Chỉ quản trị viên được cấp tài khoản.");
      const secondaryApp = appSdk.initializeApp(config, `provision-${crypto.randomUUID()}`);
      const secondaryAuth = authSdk.initializeAuth(secondaryApp, { persistence: authSdk.inMemoryPersistence });
      let created;
      let assigned = false;
      try {
        const password = "Aa9!" + crypto.randomUUID();
        ({ user: created } = await authSdk.createUserWithEmailAndPassword(secondaryAuth, email, password));
        const batch = writeBatch(db);
        batch.set(ref("profiles", created.uid), { ...profile, email: created.email, createdAt: Date.now() });
        batch.set(ref("roles", created.uid), { role, bookingAllowed: role === "student" && bookingAllowed });
        await batch.commit();
        assigned = true;
      } finally {
        if (created && !assigned) await authSdk.deleteUser(created).catch(console.warn);
        await appSdk.deleteApp(secondaryApp);
      }
    },
    async saveProfile(profile, id = auth.currentUser?.uid) {
      if (!auth.currentUser || !id) throw new Error("Bạn cần đăng nhập.");
      const profileRef = ref("profiles", id);
      await runTransaction(db, async transaction => {
        const old = (await transaction.get(profileRef)).data();
        const email = old?.email || auth.currentUser.email;
        transaction.set(profileRef, { ...profile, email, createdAt: old?.createdAt || Date.now() });
      });
    },
    async saveRole(id, role, bookingAllowed) {
      if (state.user?.role !== "admin" || id === state.user.uid) throw new Error("Bạn không thể thay đổi quyền này.");
      const access = { role, bookingAllowed: role === "student" && bookingAllowed };
      if (role === "disabled") access.disabled = true;
      await setDoc(ref("roles", id), access);
    },
    async changePassword(current, password) {
      const account = auth.currentUser;
      if (!account?.email) throw new Error("Bạn cần đăng nhập lại.");
      await authSdk.reauthenticateWithCredential(account, authSdk.EmailAuthProvider.credential(account.email, current));
      await authSdk.updatePassword(account, password);
    },
    async resetPassword(email) {
      try {
        await authSdk.sendPasswordResetEmail(auth, email);
      } catch (error) {
        if (error.code !== "auth/user-not-found") throw error;
      }
    },
    verifyResetCode(code) {
      return authSdk.verifyPasswordResetCode(auth, code);
    },
    setNewPassword(code, password) {
      return authSdk.confirmPasswordReset(auth, code, password);
    },
    signOut() {
      return authSdk.signOut(auth);
    },
    saveRoom(room) {
      return saveCatalog("rooms", room);
    },
    archiveRoom(id) {
      return updateDoc(ref("rooms", id), { status: "archived" });
    },
    async loadEquipmentImage(id, version) {
      requireUser();
      const cached = imageCache.get(id);
      if (cached?.version === version) return cached.value;
      const value = getDoc(ref("equipmentImages", id)).then(snapshot => {
        const image = snapshot.data();
        return image?.version === version ? image.data : "";
      }).catch(error => {
        if (imageCache.get(id)?.value === value) imageCache.delete(id);
        throw error;
      });
      if (imageCache.size >= 80) imageCache.delete(imageCache.keys().next().value);
      imageCache.set(id, { version, value });
      return value;
    },
    async saveEquipment(equipment, image) {
      if (image && thumbnails) {
        const data = await equipmentThumbnail(image);
        await saveCatalog("equipment", equipment, { data, version: crypto.randomUUID() });
        return;
      }
      let uploadedPath;
      if (image) {
        if (!storage) throw new Error("Dự án chưa bật Cloud Storage.");
        uploadedPath = `equipment/${equipment.id}/${crypto.randomUUID()}`;
        const fileRef = storageSdk.ref(storage, uploadedPath);
        await storageSdk.uploadBytes(fileRef, image, { contentType: image.type });
        try {
          equipment.imageUrl = await storageSdk.getDownloadURL(fileRef);
          equipment.imagePath = uploadedPath;
        } catch (error) {
          await removeImage(uploadedPath);
          throw error;
        }
      }
      let previousPath;
      try {
        previousPath = await saveCatalog("equipment", equipment, uploadedPath ? { path: uploadedPath } : undefined);
      } catch (error) {
        await removeImage(uploadedPath);
        throw error;
      }
      if (uploadedPath && previousPath !== uploadedPath) await removeImage(previousPath);
    },
    async deleteEquipment(id) {
      const equipmentRef = ref("equipment", id);
      const imagePath = await runTransaction(db, async transaction => {
        const equipment = await transaction.get(equipmentRef);
        if (!equipment.exists()) return "";
        if (committed(equipment.data())) throw new Error("Cần hoàn tất phiếu mượn trước khi xóa thiết bị.");
        transaction.delete(equipmentRef);
        if (equipment.data().imageVersion) transaction.delete(ref("equipmentImages", id));
        transaction.delete(ref("catalogCodes", `equipment_${equipment.data().code}`));
        return equipment.data().imagePath;
      });
      await removeImage(imagePath);
    },
    async addBooking(booking) {
      const user = requireUser();
      if (!canBook(user)) throw new Error("Tài khoản chưa được phép đăng ký phòng.");
      const [room, day] = await Promise.all([
        getDoc(ref("rooms", booking.roomId)),
        getDoc(ref("bookingSlots", slotKey(booking.roomId, booking.date))),
      ]);
      validateBooking(booking, room.data(), day.data()?.slots || {}, day.data()?.blocks);
      await addDoc(collection(db, "bookings"), {
        ...fields(booking), ownerId: user.uid, ownerName: user.name,
        status: "pending", createdAt: Date.now(),
      });
    },
    async reviewBooking(id, status, note = "") {
      const user = requireUser();
      await runTransaction(db, async transaction => {
        const bookingRef = ref("bookings", id);
        const snapshot = await transaction.get(bookingRef);
        if (!snapshot.exists()) throw new Error("Không tìm thấy đơn đăng ký.");
        const booking = { ...snapshot.data(), id };
        const dayRef = ref("bookingSlots", slotKey(booking.roomId, booking.date));
        const [day, room] = await Promise.all([
          transaction.get(dayRef), transaction.get(ref("rooms", booking.roomId)),
        ]);
        const blocks = day.data()?.blocks || {};
        const changed = changeBooking(booking, status, day.data()?.slots || {}, user, room.data(), blocks, note);
        const audit = status === "cancelled" ? { cancellation: changed.booking.cancellation } : { review: changed.booking.review };
        transaction.update(bookingRef, { status, updatedAt: changed.booking.updatedAt, ...audit });
        if (status === "approved" || booking.status === "approved") {
          transaction.set(dayRef, { roomId: booking.roomId, date: booking.date, slots: changed.slots, blocks });
        }
      });
    },
    async blockRoom(range, reason) {
      const user = requireUser();
      await runTransaction(db, async transaction => {
        const dayRef = ref("bookingSlots", slotKey(range.roomId, range.date));
        const snapshot = await transaction.get(dayRef);
        const slots = snapshot.data()?.slots || {};
        const blocks = changeRoomBlock(snapshot.data()?.blocks, range, slots, user, reason);
        transaction.set(dayRef, { roomId: range.roomId, date: range.date, slots, blocks });
      });
    },
    async addIncident(incident) {
      const user = requireUser();
      const source = incident.equipmentId ? "equipment" : "rooms";
      const item = await getDoc(ref(source, incident.equipmentId || incident.roomId));
      const room = source === "rooms" && item.exists() ? { ...item.data(), id: item.id } : null;
      await addDoc(collection(db, "incidents"), fields(newIncident(incident, source === "equipment" ? item.data() : null, user, room)));
    },
    async reviewIncident(id, status, note, assignment) {
      const user = requireUser();
      await runTransaction(db, async transaction => {
        const incidentRef = ref("incidents", id);
        const result = await transaction.get(incidentRef);
        if (!result.exists()) throw new Error("Không tìm thấy sự cố.");
        transaction.update(incidentRef, changeIncident(result.data(), status, note, user, assignment));
      });
    },
    async addLoan(loan) {
      const user = requireUser();
      const item = await getDoc(ref("equipment", loan.equipmentId));
      await addDoc(collection(db, "loans"), fields(createLoan(loan, item.data(), user)));
    },
    async reviewLoan(id, status, note, condition) {
      const user = requireUser();
      await runTransaction(db, async transaction => {
        const loanRef = ref("loans", id);
        const snapshot = await transaction.get(loanRef);
        if (!snapshot.exists()) throw new Error("Không tìm thấy phiếu mượn.");
        const loan = snapshot.data();
        const itemRef = ref("equipment", loan.equipmentId);
        const item = await transaction.get(itemRef);
        const { update, stock } = transitionLoan(loan, item.data(), status, user, note, condition);
        transaction.update(loanRef, update);
        if (stock) transaction.update(itemRef, { ...stock, lastLoanId: id });
      });
    },
  };
}
