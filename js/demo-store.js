import { changeBooking, changeIncident, changeRoomBlock, createDemoData, demoAccounts, newIncident, slotKey, validateBooking } from "./model.js";
import { accessFromRole, canBook, canOperate, committed, createLoan, transitionLoan, validateEquipmentChange } from "./operations.js";

export async function createDemoStore() {
  const database = await new Promise((resolve, reject) => {
    const open = indexedDB.open("quan-ly-phong-hoc", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("app").put(createDemoData(), "state");
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
  const channel = new BroadcastChannel("quan-ly-phong-hoc");
  const listeners = new Set();
  const currentUser = data => {
    const mode = sessionStorage.getItem("room-demo-account") || "admin";
    const account = demoAccounts[mode];
    if (!account) return null;
    const profile = data?.profiles.find(item => item.id === account.uid);
    const access = data?.roles.find(item => item.id === account.uid);
    return { ...account, ...(access ? accessFromRole(access) : {}), name: profile?.name || account.name };
  };

  function access(update) {
    return new Promise((resolve, reject) => {
      const transaction = database.transaction("app", update ? "readwrite" : "readonly");
      const store = transaction.objectStore("app");
      const request = store.get("state");
      let result;
      let failure;
      request.onsuccess = () => {
        result = request.result;
        result.blocks ||= {};
        result.incidents ||= [];
        result.loans ||= [];
        result.profiles ||= [];
        result.roles ||= [];
        for (const account of Object.values(demoAccounts)) {
          if (!result.profiles.some(item => item.id === account.uid)) {
            result.profiles.push({ id: account.uid, name: account.name, email: account.email, department: "", contact: "" });
          }
          if (!result.roles.some(item => item.id === account.uid)) {
            result.roles.push({ id: account.uid, role: account.role === "member" ? "lecturer" : account.role, bookingAllowed: account.bookingAllowed === true });
          }
        }
        if (!update) return;
        try {
          update(result);
          store.put(result, "state");
        } catch (error) {
          failure = error;
          transaction.abort();
        }
      };
      transaction.oncomplete = () => resolve(result);
      transaction.onabort = () => reject(failure || transaction.error);
      transaction.onerror = () => reject(transaction.error);
    });
  }

  async function refresh() {
    const data = await access();
    const user = currentUser(data);
    const bookings = user?.role === "admin" ? data.bookings : data.bookings.filter(booking => booking.ownerId === user?.uid);
    const incidents = canOperate(user) ? data.incidents : data.incidents.filter(incident => incident.ownerId === user?.uid);
    const loans = canOperate(user) ? data.loans : data.loans.filter(item => item.ownerId === user?.uid);
    const admin = user?.role === "admin";
    const profiles = admin ? data.profiles : data.profiles.filter(profile => profile.id === user?.uid);
    for (const listen of listeners) listen({ ...data, bookings, incidents, loans, profiles, roles: admin ? data.roles : [], user, loading: false });
  }

  async function write(update) {
    await access(update);
    channel.postMessage("refresh");
    await refresh();
  }

  function requireAdmin() {
    if (currentUser()?.role !== "admin") throw new Error("Thao tác này cần quyền quản trị.");
  }

  channel.onmessage = () => refresh().catch(console.error);
  return {
    mode: "demo",
    subscribe(listen) {
      listeners.add(listen);
      refresh().catch(error => listen({ error, loading: false }));
      return () => listeners.delete(listen);
    },
    async signIn(role) {
      sessionStorage.setItem("room-demo-account", role);
      await refresh();
    },
    async signOut() {
      sessionStorage.setItem("room-demo-account", "guest");
      await refresh();
    },
    async saveRoom(room) {
      requireAdmin();
      await write(data => {
        if (data.rooms.some(item => item.id !== room.id && item.code === room.code)) throw new Error("Mã phòng đã tồn tại.");
        data.rooms = data.rooms.filter(item => item.id !== room.id).concat(room);
      });
    },
    async archiveRoom(id) {
      requireAdmin();
      await write(data => {
        const room = data.rooms.find(item => item.id === id);
        if (!room) throw new Error("Không tìm thấy phòng.");
        room.status = "archived";
      });
    },
    async saveEquipment(equipment, image) {
      if (!canOperate(currentUser())) throw new Error("Bạn không có quyền quản lý thiết bị.");
      if (image) equipment.imageUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(image);
      });
      await write(data => {
        if (data.equipment.some(item => item.id !== equipment.id && item.code === equipment.code)) throw new Error("Mã thiết bị đã tồn tại.");
        const previous = data.equipment.find(item => item.id === equipment.id);
        validateEquipmentChange(equipment, previous);
        data.equipment = data.equipment.filter(item => item.id !== equipment.id).concat({ ...previous, ...equipment });
      });
    },
    async deleteEquipment(id) {
      if (!canOperate(currentUser())) throw new Error("Bạn không có quyền quản lý thiết bị.");
      await write(data => {
        if (committed(data.equipment.find(item => item.id === id))) throw new Error("Cần hoàn tất phiếu mượn trước khi xóa.");
        data.equipment = data.equipment.filter(item => item.id !== id);
      });
    },
    async addBooking(booking) {
      await write(data => {
        const user = currentUser(data);
        if (!canBook(user)) throw new Error("Bạn chưa có quyền đăng ký phòng.");
        const key = slotKey(booking.roomId, booking.date);
        validateBooking(booking, data.rooms.find(item => item.id === booking.roomId), data.slots[key] || {}, data.blocks[key]);
        data.bookings.push({ ...booking, ownerId: user.uid, ownerName: user.name, status: "pending", createdAt: Date.now() });
      });
    },
    async reviewBooking(id, status, note = "") {
      await write(data => {
        const index = data.bookings.findIndex(item => item.id === id);
        if (index < 0) throw new Error("Không tìm thấy đơn đăng ký.");
        const booking = data.bookings[index];
        const key = slotKey(booking.roomId, booking.date);
        const changed = changeBooking(booking, status, data.slots[key] || {}, currentUser(), data.rooms.find(room => room.id === booking.roomId), data.blocks[key], note);
        data.bookings[index] = changed.booking;
        data.slots[key] = changed.slots;
      });
    },
    async blockRoom(range, reason) {
      requireAdmin();
      await write(data => {
        const key = slotKey(range.roomId, range.date);
        data.blocks[key] = changeRoomBlock(data.blocks[key], range, data.slots[key] || {}, currentUser(), reason);
      });
    },
    async addIncident(incident) {
      await write(data => {
        data.incidents.push(newIncident(incident, data.equipment.find(item => item.id === incident.equipmentId), currentUser(data), data.rooms.find(item => item.id === incident.roomId)));
      });
    },
    async reviewIncident(id, status, note, assignment) {
      await write(data => {
        const incident = data.incidents.find(item => item.id === id);
        if (!incident) throw new Error("Không tìm thấy sự cố.");
        Object.assign(incident, changeIncident(incident, status, note, currentUser(data), assignment));
      });
    },
    async addLoan(loan) {
      await write(data => { data.loans.push(createLoan(loan, data.equipment.find(item => item.id === loan.equipmentId), currentUser(data))); });
    },
    async reviewLoan(id, status, note, condition) {
      await write(data => {
        const loan = data.loans.find(item => item.id === id);
        if (!loan) throw new Error("Không tìm thấy phiếu mượn.");
        const item = data.equipment.find(item => item.id === loan.equipmentId);
        const { update, stock } = transitionLoan(loan, item, status, currentUser(data), note, condition);
        Object.assign(loan, update);
        if (stock) Object.assign(item, stock);
      });
    },
    async saveProfile(profile, id = currentUser()?.uid) {
      if (!currentUser() || !id) throw new Error("Cần đăng nhập.");
      await write(data => {
        if (currentUser(data)?.uid !== id && currentUser(data)?.role !== "admin") throw new Error("Bạn chỉ được sửa hồ sơ của mình.");
        const old = data.profiles.find(record => record.id === id);
        if (old) Object.assign(old, profile);
      });
    },
  };
}
