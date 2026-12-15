import { firebaseConfig } from "./firebase-config.js";
import { renderAuthPage } from "./auth-view.js";
import { createDemoStore } from "./demo-store.js";
import { bookingStatuses, csvRow, dateKey, displayDate, equipmentStatuses, periodLabel, periods, reportRows, roomStatuses, shiftDate } from "./model.js";
import { button, empty, escape, icon, matches, options, renderPage, safeImage, titles } from "./views.js";
import { accessFromRole, availableEquipment, canBook, canBorrow, equipmentQuantity, loanStatuses, notificationsFor, reportSummary, returnConditions, roles, roomTypes } from "./operations.js";

const main = document.querySelector("main");
const dialog = document.querySelector("dialog");
const toast = document.querySelector("#toast");
const navigation = document.querySelector("#navigation");
const menu = document.querySelector("#menu-toggle");
const backdrop = document.querySelector("#drawer-backdrop");
const defaults = () => {
  const today = dateKey();
  return { search: "", status: "", sort: "asc", room: "", category: "", place: "", equipment: "", view: "week", date: today, from: shiftDate(today, -6), to: shiftDate(today, 7) };
};
const filters = Object.fromEntries(Object.keys(titles).map(key => [key, defaults()]));
let page = "tong-quan";
let state = { loading: true, rooms: [], equipment: [], bookings: [], slots: {}, blocks: {}, incidents: [], loans: [], profiles: [], roles: [], user: null };
let store;
let toastTimer;
let imageObserver;
let authStep = new URLSearchParams(location.search).get("dat-lai") === "1" ? "reset" : "login";
let authEmail = "";
const loginRoute = "/dang-nhap";
const resetRoute = "/dat-lai-mat-khau";
let resetStep = "";
let resetCode = "";

function refreshIcons() {
  window.lucide?.createIcons();
}

function readRoute() {
  if ([loginRoute, resetRoute].includes(location.pathname.replace(/\/+$/, ""))) {
    page = "dang-nhap";
    return;
  }
  const [path, query] = location.hash.slice(1).split("?");
  page = Object.hasOwn(titles, path) ? path : "tong-quan";
  const params = new URLSearchParams(query);
  for (const key of ["search", "room", "equipment"]) {
    if (params.has(key)) filters[page][key] = params.get(key);
  }
  if (page === "muon-tra" && !params.has("equipment")) filters[page].equipment = "";
}

function preparePasswordAction() {
  if (location.pathname.replace(/\/+$/, "") !== resetRoute) return;
  const params = new URLSearchParams(location.search);
  const mode = params.get("mode");
  const code = params.get("oobCode");
  resetCode = code && (!mode || mode === "resetPassword") ? code : "";
  resetStep = resetCode ? "checking" : params.get("dan-link") === "1" ? "paste" : "invalid";
  history.replaceState(null, "", resetRoute);
}

function loginDestination() {
  const hash = new URLSearchParams(location.search).get("next") || "";
  const path = hash.slice(1).split("?")[0];
  return hash.startsWith("#") && Object.hasOwn(titles, path) ? `/${hash}` : "/#tong-quan";
}

function loginPath() {
  return location.hash ? `${loginRoute}?next=${encodeURIComponent(location.hash)}` : loginRoute;
}

function initials(user) {
  if (!user) return "?";
  if (user.role === "admin" && store?.mode === "demo") return "AD";
  return user.name.split(/\s+/).slice(0, 2).map(word => word[0]).join("").toUpperCase().slice(0, 2);
}

function loadVisibleEquipmentImages() {
  imageObserver?.disconnect();
  if (!store?.loadEquipmentImage) return;
  const nodes = main.querySelectorAll("[data-equipment-image]");
  if (!nodes.length) return;
  const reveal = async node => {
    try {
      const url = safeImage(await store.loadEquipmentImage(node.dataset.equipmentImage, node.dataset.imageVersion));
      if (url && node.isConnected) {
        node.src = url;
        node.hidden = false;
      }
    } catch {
      // Keep the rest of the equipment card usable if its image is unavailable.
    }
  };
  if (!("IntersectionObserver" in window)) {
    nodes.forEach(reveal);
    return;
  }
  imageObserver = new IntersectionObserver((entries, observer) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      observer.unobserve(entry.target);
      const image = entry.target.querySelector("[data-equipment-image]");
      if (image) void reveal(image);
    }
  }, { rootMargin: "80px" });
  nodes.forEach(node => imageObserver.observe(node.closest("article")));
}

function render() {
  if (page !== "dang-nhap" && store?.mode === "firebase" && !state.loading && !state.error && !state.user) {
    history.replaceState(null, "", loginPath());
    setDrawer(false);
    readRoute();
  }
  document.body.classList.toggle("auth-layout", page === "dang-nhap");
  if (page === "dang-nhap") {
    imageObserver?.disconnect();
    main.innerHTML = renderAuthPage({ state, mode: store?.mode, step: authStep, email: authEmail, returnPath: loginDestination(), resetStep });
    document.title = resetStep ? "Đặt lại mật khẩu · Phòng học" : "Đăng nhập · Phòng học";
    refreshIcons();
    return;
  }
  const focused = document.activeElement;
  const focusedFilter = main.contains(focused) ? focused.dataset.filter : null;
  const selection = focused?.type === "search" ? [focused.selectionStart, focused.selectionEnd] : null;
  main.innerHTML = renderPage(page, state, filters[page], store?.mode);
  loadVisibleEquipmentImages();
  if (focusedFilter) {
    const restored = main.querySelector(`[data-filter="${focusedFilter}"]`);
    restored?.focus({ preventScroll: true });
    if (restored?.type === "search" && selection) restored.setSelectionRange(...selection);
  }
  const { user, bookings } = state;
  const count = bookings.filter(item => item.status === "pending").length;
  const name = user?.name || "Khách";
  const role = user ? roles[user.role] || "Người đăng ký" : "Chưa đăng nhập";
  document.querySelector("#breadcrumb").textContent = titles[page];
  document.querySelector("#demo-mode").hidden = store?.mode !== "demo";
  document.querySelector("#header-avatar").textContent = initials(user);
  document.querySelector("#sidebar-user").innerHTML = `
    <span class="avatar">${escape(initials(user))}</span><span><strong>${escape(name)}</strong><small>${role}</small></span>${icon("chevrons-up-down")}`;
  const navCount = document.querySelector("#nav-count");
  navCount.textContent = count;
  navCount.hidden = !count;
  document.querySelector("#notification-dot").hidden = !notificationsFor(state).length;
  for (const link of navigation.querySelectorAll("a")) {
    if (link.hasAttribute("data-admin-only")) link.hidden = user?.role !== "admin";
    if (link.hash === `#${page}`) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  document.title = `${titles[page]} · Phòng học`;
  refreshIcons();
}

function showToast(text) {
  toast.textContent = text;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; }, 4500);
}

function setDrawer(open) {
  document.body.classList.toggle("drawer-open", open);
  backdrop.hidden = !open;
  menu.setAttribute("aria-expanded", String(open));
}

function changeRoute() {
  readRoute();
  if (dialog.open) dialog.close();
  setDrawer(false);
  render();
  window.scrollTo(0, 0);
  main.focus({ preventScroll: true });
}

function openDialog(title, content) {
  dialog.innerHTML = `<div class="panel-head"><h2 id="dialog-title">${escape(title)}</h2>
    <button type="button" class="icon-button" aria-label="Đóng" data-action="close">${icon("x")}</button></div>
    <div class="dialog-body">${content}</div>`;
  refreshIcons();
  if (!dialog.open) dialog.showModal();
  (dialog.querySelector("[autofocus]") || dialog.querySelector("button")).focus();
}

const formActions = label => `<p class="error" data-form-error role="alert" hidden></p><div class="dialog-actions">
  ${button("Đóng", "close")}<button class="btn primary" type="submit">${escape(label)}</button></div>`;

function input(label, name, value = "", attributes = "") {
  return `<label>${label}<input name="${name}" value="${escape(value)}" ${attributes}></label>`;
}

function select(label, name, values, selected) {
  return `<div class="field"><label for="field-${name}">${label}</label>
    <select id="field-${name}" required name="${name}">${options(values, selected)}</select></div>`;
}

function openRoom(id) {
  const room = state.rooms.find(item => item.id === id) || {};
  openDialog(room.id ? "Sửa phòng học" : "Thêm phòng học", `<form data-form="room" data-id="${escape(id)}">
    <div class="form-grid">
      ${input("Mã phòng", "code", room.code, 'required maxlength="20" autofocus')}
      ${input("Tòa nhà", "building", room.building, 'required maxlength="50"')}
    </div>
    ${input("Tên phòng", "name", room.name, 'required maxlength="80"')}
    <div class="form-grid">
      ${input("Sức chứa", "capacity", room.capacity, 'required type="number" min="1" max="1000"')}
      ${select("Loại phòng", "type", Object.fromEntries([...new Set([...roomTypes, room.type].filter(Boolean))].map(type => [type, type])), room.type)}
    </div>
    <div class="form-grid">
      ${input("Tầng", "floor", room.floor, 'maxlength="20"')}
      ${input("Vị trí", "location", room.location, 'maxlength="100"')}
    </div>
    ${select("Trạng thái", "status", roomStatuses, room.status || "active")}${formActions("Lưu phòng")}</form>`);
}

function openEquipment(id) {
  if (!state.rooms.length) return showToast("Hãy tạo phòng học trước khi thêm thiết bị.");
  const item = state.equipment.find(record => record.id === id) || {};
  const rooms = Object.fromEntries(state.rooms.map(room => [room.id, `${room.code} · ${room.name}`]));
  openDialog(item.id ? "Sửa thiết bị" : "Thêm thiết bị", `<form data-form="equipment" data-id="${escape(id)}">
    <div class="form-grid">
      ${input("Mã thiết bị", "code", item.code, 'required maxlength="20" autofocus')}
      ${input("Loại thiết bị", "type", item.type, 'required maxlength="40"')}
    </div>
    ${input("Tên thiết bị", "name", item.name, 'required maxlength="80"')}
    ${input("Số lượng", "quantity", equipmentQuantity(item), 'required type="number" min="1" max="10000"')}
    <div class="form-grid">
      ${select("Phòng", "roomId", rooms, item.roomId)}
      ${select("Trạng thái", "status", equipmentStatuses, item.status || "active")}
    </div>
    ${store.supportsImages === false ? "" : `<label>Ảnh thiết bị (JPEG, PNG hoặc WebP, tối đa 3 MB)
      <input name="image" type="file" accept="image/jpeg,image/png,image/webp">
      ${store.compressesImages ? '<small class="text-muted">Ảnh được tự động nén trước khi lưu.</small>' : ""}</label>`}
    ${formActions("Lưu thiết bị")}</form>`);
}

function openBooking(period = 1, defaultRoom = "") {
  if (!state.user) return openSignIn();
  if (!canBook(state.user)) return showToast("Tài khoản chưa được phép đăng ký phòng.");
  const active = state.rooms.filter(room => room.status === "active");
  if (!active.length) return showToast("Hiện không có phòng đang hoạt động.");
  const rooms = Object.fromEntries(active.map(room => [room.id, `${room.code} · ${room.name}`]));
  const choices = Object.fromEntries(periods.map((time, index) => [index + 1, `Tiết ${index + 1} · ${time}`]));
  const today = dateKey();
  const calendarFilter = filters["lich-su-dung"];
  const selected = defaultRoom || (page === "lich-su-dung" ? selectedRoom()?.id : "");
  const day = page === "lich-su-dung" && calendarFilter.date >= today ? calendarFilter.date : today;
  openDialog("Đăng ký sử dụng phòng", `<form data-form="booking">
    ${select("Phòng học", "roomId", rooms, selected)}
    ${input("Ngày sử dụng", "date", day, `type="date" min="${today}" required`)}
    <div class="form-grid">
      ${select("Từ tiết", "start", choices, period)}
      ${select("Đến tiết", "end", choices, period)}
    </div>
    <label>Mục đích sử dụng<textarea name="purpose" required minlength="3" maxlength="160" placeholder="Ví dụ: Thực hành lập trình" autofocus></textarea></label>
    ${formActions("Gửi đăng ký")}</form>`);
}

function openSignIn() {
  if (page !== "dang-nhap") {
    location.assign(loginPath());
    return;
  }
  authEmail = main.querySelector('input[name="email"]')?.value || authEmail;
  authStep = "login";
  render();
  main.querySelector("#auth-email")?.focus();
}

function openPasswordReset() {
  authEmail = main.querySelector('input[name="email"]')?.value || "";
  authStep = "reset";
  render();
  main.querySelector("#auth-email")?.focus();
}

function togglePassword(target) {
  const password = document.getElementById(target.getAttribute("aria-controls"));
  if (!password || !main.contains(password)) return;
  const visible = password.type === "password";
  password.type = visible ? "text" : "password";
  const label = password.labels?.[0]?.textContent?.toLowerCase() || "mật khẩu";
  target.setAttribute("aria-label", `${visible ? "Ẩn" : "Hiện"} ${label}`);
  target.innerHTML = icon(visible ? "eye-off" : "eye");
  refreshIcons();
}

async function verifyPasswordAction() {
  resetStep = "checking";
  render();
  try {
    await store.verifyResetCode(resetCode);
    resetStep = "verified";
  } catch (error) {
    if (error.code === "auth/network-request-failed") {
      resetStep = "retry";
    } else {
      resetCode = "";
      resetStep = "invalid";
    }
  }
  render();
}

function resetCodeFromLink(text) {
  let url;
  try {
    url = new URL(text.replace(/&amp;/gi, "&"));
  } catch {
    throw new Error("Hãy dán địa chỉ đầy đủ của liên kết trong email.");
  }
  const isFirebaseLink = url.origin === `https://${firebaseConfig?.authDomain}` && url.pathname === "/__/auth/action";
  const isAppLink = url.origin === location.origin && url.pathname.replace(/\/$/, "") === resetRoute;
  const mode = url.searchParams.get("mode");
  if (!(isFirebaseLink || isAppLink) || (mode && mode !== "resetPassword")) {
    throw new Error("Địa chỉ này không phải liên kết đặt mật khẩu của hệ thống.");
  }
  const code = url.searchParams.get("oobCode");
  if (!code) throw new Error("Liên kết thiếu mã. Hãy sao chép địa chỉ đầy đủ trong email mới nhất.");
  return code;
}

function selectedRoom() {
  return state.rooms.find(room => room.id === filters["lich-su-dung"].room)
    || [...state.rooms].sort((a, b) => a.code.localeCompare(b.code, "vi", { numeric: true }))[0];
}

function openBlock() {
  const room = selectedRoom();
  if (!room || state.user?.role !== "admin") return;
  const date = filters["lich-su-dung"].date;
  const choices = Object.fromEntries(periods.map((time, index) => [index + 1, `Tiết ${index + 1} · ${time}`]));
  openDialog("Khóa tiết của phòng", `<form data-form="block" data-id="${escape(room.id)}">
    <p class="text-muted">${escape(room.name)} · ${displayDate(date, true)}</p>
    <input type="hidden" name="date" value="${escape(date)}">
    <div class="form-grid">${select("Từ tiết", "start", choices, 1)}${select("Đến tiết", "end", choices, 1)}</div>
    ${input("Lý do khóa", "reason", "", 'required minlength="3" maxlength="120" autofocus placeholder="Ví dụ: Bảo trì máy lạnh"')}
    ${formActions("Khóa tiết")}</form>`);
}

function openIncident(id, roomId) {
  if (!state.user) return openSignIn();
  if (!state.equipment.length && !state.rooms.length) return showToast("Chưa có phòng hoặc thiết bị để báo sự cố.");
  const group = (label, items, prefix) => `<optgroup label="${label}">${options(Object.fromEntries(
    items.map(item => [`${prefix}:${item.id}`, `${item.code} · ${item.name}`])
  ), roomId ? `room:${roomId}` : id ? `equipment:${id}` : "")}</optgroup>`;
  openDialog("Báo sự cố", `<form data-form="incident">
    <label>Phòng học hoặc thiết bị<select name="subject" required>
      <option value="">Chọn đối tượng</option>${group("Phòng học", state.rooms, "room")}${group("Thiết bị", state.equipment, "equipment")}
    </select></label>
    <label>Mô tả sự cố<textarea name="description" required minlength="5" maxlength="480" autofocus placeholder="Mô tả hiện tượng và thời điểm phát hiện"></textarea></label>
    ${formActions("Gửi báo cáo")}</form>`);
}

function openIncidentReview(id, status) {
  const close = status === "resolved";
  const item = state.incidents.find(record => record.id === id);
  if (!item) return;
  const staff = Object.fromEntries(state.roles.filter(record => accessFromRole(record).role === "facilities")
    .map(record => [record.id, state.profiles.find(profile => profile.id === record.id)?.name || record.id]));
  if (item.assigneeId) staff[item.assigneeId] = item.assigneeName;
  staff[state.user.uid] = state.user.name;
  openDialog(close ? "Ghi kết quả xử lý" : "Tiếp nhận sự cố", `<form data-form="incident-review" data-id="${escape(id)}">
    <p class="text-muted">${escape(item.equipmentCode)} · ${escape(item.equipmentName)}</p>
    <input type="hidden" name="status" value="${status}">
    ${!close && state.user.role === "admin" ? select("Người phụ trách", "assigneeId", staff, item.assigneeId || state.user.uid) : ""}
    ${!close ? input("Ngày bảo trì", "maintenanceDate", item.maintenanceDate, 'type="date"') : ""}
    <label>${close ? "Kết quả xử lý" : "Ghi chú tiếp nhận"}<textarea name="note" maxlength="480" ${close ? 'required minlength="5"' : ""} autofocus></textarea></label>
    ${formActions(close ? "Đóng sự cố" : "Tiếp nhận")}</form>`);
}

function openProfile(id) {
  const uid = id || state.user?.uid;
  const record = state.profiles.find(profile => profile.id === uid);
  openDialog("Cập nhật hồ sơ", `<form data-form="profile" data-id="${escape(uid)}">
    ${input("Họ tên", "name", record?.name || state.user?.name, 'required minlength="2" maxlength="80" autofocus')}
    ${input("Đơn vị / lớp", "department", record?.department, 'maxlength="100"')}
    ${input("Thông tin liên hệ", "contact", record?.contact, 'maxlength="64"')}
    ${formActions("Lưu hồ sơ")}</form>`);
}

function openRole(id) {
  const profile = state.profiles.find(item => item.id === id);
  if (!profile || id === state.user?.uid) return;
  const access = accessFromRole(state.roles.find(item => item.id === id));
  const choices = Object.fromEntries(Object.entries(roles).filter(([value]) => value !== "unassigned"));
  openDialog("Phân quyền tài khoản", `<form data-form="role" data-id="${escape(id)}">
    <p class="text-muted">${escape(profile.name)} · ${escape(profile.email)}</p>
    ${select("Vai trò", "role", choices, access.role === "unassigned" ? "student" : access.role)}
    <label class="checkbox-field"><input type="checkbox" name="bookingAllowed"${access.bookingAllowed ? " checked" : ""}> Cho phép sinh viên đăng ký phòng</label>
    ${formActions("Lưu quyền")}</form>`);
}

function openPasswordChange() {
  openDialog("Đổi mật khẩu", `<form data-form="change-password">
    ${input("Mật khẩu hiện tại", "current", "", 'required type="password" autocomplete="current-password" autofocus')}
    ${input("Mật khẩu mới", "password", "", 'required minlength="6" type="password" autocomplete="new-password"')}
    ${input("Nhập lại mật khẩu mới", "confirmation", "", 'required minlength="6" type="password" autocomplete="new-password"')}
    ${formActions("Đổi mật khẩu")}</form>`);
}

function openLoan(id) {
  if (!state.user) return openSignIn();
  if (!canBorrow(state.user)) return showToast("Tài khoản chưa được phép mượn thiết bị.");
  const available = state.equipment.filter(item => availableEquipment(item) > 0);
  if (!available.length) return showToast("Chưa có thiết bị có thể mượn.");
  const choices = Object.fromEntries(available.map(item => [item.id, `${item.code} · ${item.name} · Còn ${availableEquipment(item)}`]));
  openDialog("Đăng ký mượn thiết bị", `<form data-form="loan">
    ${select("Thiết bị", "equipmentId", choices, id)}
    ${input("Số lượng", "quantity", "1", 'required type="number" min="1" max="10000"')}
    <div class="form-grid">
      ${input("Ngày nhận", "startDate", dateKey(), `type="date" min="${dateKey()}" required`)}
      ${input("Hạn trả", "dueDate", dateKey(), `type="date" min="${dateKey()}" required`)}
    </div>
    <label>Mục đích<textarea name="purpose" required minlength="3" maxlength="160"></textarea></label>
    ${formActions("Gửi phiếu mượn")}</form>`);
}

function openLoanReview(id, status) {
  const item = state.loans.find(loan => loan.id === id);
  if (!item) return;
  const label = { approved: "Duyệt phiếu", rejected: "Từ chối phiếu", borrowed: "Xác nhận bàn giao", returned: "Xác nhận đã trả", cancelled: "Hủy phiếu" }[status];
  openDialog(label, `<form data-form="loan-review" data-id="${escape(id)}">
    <input type="hidden" name="status" value="${status}">
    <p class="text-muted">${escape(item.equipmentName)} · ${item.quantity} thiết bị · Hạn trả ${displayDate(item.dueDate)}</p>
    ${status === "returned" ? select("Tình trạng khi nhận lại", "condition", returnConditions, "active") : ""}
    <label>${status === "rejected" ? "Lý do từ chối" : "Ghi chú"}<textarea name="note" ${status === "rejected" ? 'required minlength="3"' : ""} maxlength="240"></textarea></label>
    ${formActions(label)}</form>`);
}

function loanDetail(id) {
  const item = state.loans.find(loan => loan.id === id);
  if (!item) return;
  openDialog("Lịch sử phiếu mượn", `<p class="text-muted">${escape(item.equipmentName)} · ${item.quantity} thiết bị · ${displayDate(item.startDate)} đến ${displayDate(item.dueDate)}</p>
    <p class="incident-description">${escape(item.purpose)}</p>
    <ul class="booking-history"><li><strong>Gửi yêu cầu · ${escape(item.ownerName)}</strong></li>
      ${item.history.map(entry => `<li><strong>${escape(loanStatuses[entry.status])}</strong><small>${new Date(entry.at).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}</small>
        ${entry.condition ? `<p>${escape(returnConditions[entry.condition])}</p>` : ""}${entry.note ? `<p>${escape(entry.note)}</p>` : ""}</li>`).join("")}
    </ul>`);
}

function bookingDetail(id) {
  const item = state.bookings.find(record => record.id === id);
  if (!item) return;
  const room = state.rooms.find(record => record.id === item.roomId);
  const format = at => new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short",
  }).format(new Date(at));
  const entry = (title, action) => action ? `<li><strong>${title}</strong><small>${format(action.at)}</small>
    ${action.note ? `<p>${escape(action.note)}</p>` : ""}</li>` : "";
  openDialog("Chi tiết đăng ký", `<p class="text-muted">${escape(room?.name || item.roomId)} · ${displayDate(item.date, true)} · ${periodLabel(item)}</p>
    <p class="incident-description">${escape(item.purpose)}</p>
    <ul class="booking-history">
      <li><strong>Gửi yêu cầu · ${escape(item.ownerName)}</strong><small>${format(item.createdAt)}</small></li>
      ${entry(item.status === "rejected" ? "Từ chối" : "Duyệt đơn", item.review)}
      ${entry("Hủy đơn", item.cancellation)}
    </ul>
    <p class="text-muted">Trạng thái hiện tại · ${escape(bookingStatuses[item.status])}</p>`);
}

function openBookingDecision(id, status) {
  const reject = status === "rejected";
  openDialog(reject ? "Từ chối đơn đăng ký" : "Hủy đơn đăng ký", `<form data-form="booking-decision" data-id="${escape(id)}">
    <input type="hidden" name="status" value="${status}">
    <p class="text-muted">${reject ? "Lý do sẽ được hiển thị cho người gửi đơn." : "Nếu đơn đã được duyệt, các tiết của đơn sẽ được mở lại."}</p>
    <label>${reject ? "Lý do từ chối" : "Lý do hủy (không bắt buộc)"}<textarea name="note" ${reject ? 'required minlength="3"' : ""} maxlength="240" autofocus></textarea></label>
    ${formActions(reject ? "Từ chối" : "Hủy đơn")}</form>`);
}

function roleFields(role = "lecturer", bookingAllowed = false, canDisable = false) {
  const choices = { admin: roles.admin, lecturer: roles.lecturer, student: roles.student, facilities: roles.facilities };
  if (canDisable) choices.disabled = roles.disabled;
  return `${select("Vai trò", "role", choices, role)}
    <label><input name="bookingAllowed" type="checkbox"${bookingAllowed ? " checked" : ""}> Cho phép sinh viên đăng ký phòng</label>`;
}

function openNewAccount() {
  openDialog("Thêm tài khoản", `<form data-form="account-create">
    ${input("Email", "email", "", 'type="email" required maxlength="256" autocomplete="off"')}
    ${input("Họ và tên", "name", "", 'required minlength="2" maxlength="80"')}
    ${input("Đơn vị", "department", "", 'maxlength="100"')}
    ${input("Thông tin liên hệ", "contact", "", 'maxlength="64"')}
    ${roleFields()}
    ${store.mode === "firebase" ? '<p class="text-muted">Người dùng chọn “Thiết lập hoặc quên mật khẩu” tại trang đăng nhập để đặt mật khẩu lần đầu.</p>' : ""}
    ${formActions("Tạo tài khoản")}</form>`);
}

function shiftCalendarMonth(amount) {
  const calendar = filters["lich-su-dung"];
  const [year, month] = calendar.date.split("-").map(Number);
  calendar.date = new Date(Date.UTC(year, month - 1 + amount, 1)).toISOString().slice(0, 10);
  render();
}

async function exportReport(format = "csv") {
  if (state.user?.role !== "admin") return;
  const { from, to, status } = filters["bao-cao"];
  const rows = reportRows(state.bookings, state.rooms, from, to, status);
  const data = [
    ["Ngày", "Phòng", "Tiết đầu", "Tiết cuối", "Mục đích", "Người đăng ký", "Trạng thái", "Ghi chú xử lý"],
    ...rows.map(item => [item.date, item.code, item.start, item.end, item.purpose, item.ownerName, bookingStatuses[item.status], item.cancellation?.note || item.review?.note || ""]),
  ];
  if (format === "xlsx") {
    if (!window.XLSX) {
      await new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = "/assets/xlsx.mini.min.js";
        script.onload = resolve;
        script.onerror = () => reject(new Error("Chưa tải được tính năng xuất Excel."));
        document.head.append(script);
      });
    }
    const xlsx = window.XLSX;
    if (!xlsx) throw new Error("Chưa tải được tính năng xuất Excel.");
    const book = xlsx.utils.book_new();
    xlsx.utils.book_append_sheet(book, xlsx.utils.aoa_to_sheet(data), "Đăng ký phòng");
    const totals = [
      ...reportSummary(state, rows),
      ["Lượt mượn theo ngày nhận", state.loans.filter(item => item.startDate >= from && item.startDate <= to).length],
    ];
    xlsx.utils.book_append_sheet(book, xlsx.utils.aoa_to_sheet([["Chỉ số", "Giá trị"], ...totals]), "Thống kê");
    xlsx.utils.book_append_sheet(book, xlsx.utils.aoa_to_sheet([["Mã", "Thiết bị", "Số lượng", "Tình trạng"],
      ...state.equipment.map(item => [item.code, item.name, equipmentQuantity(item), equipmentStatuses[item.status]])]), "Thiết bị");
    xlsx.writeFile(book, `bao-cao_${from}_${to}.xlsx`, { compression: true });
    return showToast("Đã tạo tệp báo cáo Excel.");
  }
  if (!rows.length) return;
  const file = URL.createObjectURL(new Blob(["\uFEFF", data.map(csvRow).join("\r\n")], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = file;
  link.download = `lich-su-dung_${from}_${to}.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(file), 1000);
  showToast("Đã tạo tệp báo cáo CSV.");
}

function confirmAction(title, description, name, id, label, tone = "danger") {
  openDialog(title, `<p class="text-muted">${escape(description)}</p><div class="dialog-actions">
    ${button("Quay lại", "close")}${button(label, name, { id, style: tone })}</div>`);
}

function searchResults(query) {
  const box = dialog.querySelector("#search-results");
  if (!box) return;
  const list = [
    ...state.rooms.map(item => ({ ...item, route: "phong-hoc", label: "Phòng" })),
    ...state.equipment.map(item => ({ ...item, route: "thiet-bi", label: "Thiết bị" })),
  ].filter(item => matches(query, item.code, item.name, item.type, item.building)).slice(0, 8);
  box.innerHTML = list.length
    ? list.map(item => `<a href="#${item.route}?search=${encodeURIComponent(item.code)}">${escape(item.code)} · ${escape(item.name)} <span class="text-muted">(${item.label})</span></a>`).join("")
    : empty("Chưa tìm thấy phòng hoặc thiết bị phù hợp.");
}

function formatError(error) {
  const descriptions = {
    "auth/invalid-credential": "Email hoặc mật khẩu không đúng.",
    "auth/invalid-email": "Địa chỉ email không hợp lệ.",
    "auth/weak-password": "Mật khẩu mới cần ít nhất 6 ký tự.",
    "auth/password-does-not-meet-requirements": "Mật khẩu mới chưa đáp ứng yêu cầu bảo mật.",
    "auth/too-many-requests": "Có quá nhiều lần thử. Vui lòng thử lại sau.",
    "permission-denied": "Tài khoản của bạn không có quyền thực hiện thao tác này.",
    "storage/unauthorized": "Tài khoản chưa có quyền tải ảnh lên.",
    "unavailable": "Không thể kết nối dịch vụ. Hãy kiểm tra kết nối rồi thử lại.",
  };
  return descriptions[error.code] || error.message || "Có lỗi khi xử lý. Vui lòng thử lại.";
}

function dataValue(data, field) {
  return String(data.get(field) || "").trim();
}

async function submit(event) {
  const { target: form } = event;
  if (!form.matches("form[data-form]")) return;
  event.preventDefault();
  const data = new FormData(form);
  const submitButton = form.querySelector('[type="submit"]');
  const errorBox = form.querySelector("[data-form-error]");
  const id = form.dataset.id || crypto.randomUUID();
  const values = (...keys) => Object.fromEntries(keys.map(key => [key, dataValue(data, key)]));
  const type = form.dataset.form;
  const code = dataValue(data, "code").toUpperCase();
  submitButton.disabled = true;
  errorBox.hidden = true;
  try {
    if (type === "room" || type === "equipment") {
      if (!/^[A-Z0-9_-]{1,20}$/.test(code)) throw new Error("Mã chỉ gồm chữ không dấu, số, dấu gạch dưới hoặc gạch ngang.");
      if (!dataValue(data, "name") || !dataValue(data, "type")) throw new Error("Nhập tên và loại.");
    }
    if (type === "room") {
      if (!dataValue(data, "building")) throw new Error("Nhập tên tòa nhà.");
      await store.saveRoom({ id, code, ...values("name", "type", "building", "floor", "location", "status"), capacity: Number(data.get("capacity")) });
    }
    if (type === "equipment") {
      const file = data.get("image");
      const image = file?.size ? file : null;
      if (image && (image.size > 3 * 1024 * 1024 || !["image/jpeg", "image/png", "image/webp"].includes(image.type))) {
        throw new Error("Chọn ảnh JPEG, PNG hoặc WebP tối đa 3 MB.");
      }
      const old = state.equipment.find(item => item.id === id);
      await store.saveEquipment({ id, code, ...values("name", "type", "roomId", "status"), quantity: Number(data.get("quantity")), imageUrl: old?.imageUrl || "", imagePath: old?.imagePath || "" }, image);
    }
    if (type === "booking") {
      await store.addBooking({ id, ...values("roomId", "date", "purpose"), start: Number(data.get("start")), end: Number(data.get("end")) });
      filters["dang-ky"].status = "";
      location.hash = "#dang-ky";
    }
    if (type === "login") {
      authEmail = dataValue(data, "email");
      await store.signIn(authEmail, String(data.get("password")));
      location.replace(loginDestination());
      return;
    }
    if (type === "reset-password") {
      authEmail = dataValue(data, "email");
      await store.resetPassword(authEmail);
      authStep = "sent";
      render();
      main.focus();
      return;
    }
    if (type === "paste-password-link") {
      resetCode = resetCodeFromLink(dataValue(data, "link"));
      await verifyPasswordAction();
      return;
    }
    if (type === "confirm-password") {
      const password = String(data.get("password"));
      if (password !== data.get("confirmation")) throw new Error("Hai mật khẩu bạn nhập chưa khớp.");
      await store.setNewPassword(resetCode, password);
      resetCode = "";
      resetStep = "changed";
      render();
      main.focus();
      return;
    }
    if (type === "block") {
      const reason = dataValue(data, "reason");
      if (reason.length < 3) throw new Error("Nhập lý do khóa từ 3 đến 120 ký tự.");
      await store.blockRoom({ roomId: id, ...values("date"), start: Number(data.get("start")), end: Number(data.get("end")) }, reason);
    }
    if (type === "incident") {
      const [kind, subjectId] = dataValue(data, "subject").split(":");
      if (!subjectId || !["equipment", "room"].includes(kind)) throw new Error("Chọn phòng học hoặc thiết bị.");
      await store.addIncident({ id, equipmentId: kind === "equipment" ? subjectId : "", roomId: kind === "room" ? subjectId : "", ...values("description") });
      filters["su-co"].status = "";
      location.hash = "#su-co";
    }
    if (type === "incident-review") {
      const assignment = data.has("maintenanceDate") ? values("maintenanceDate") : {};
      if (data.has("assigneeId")) {
        assignment.assigneeId = dataValue(data, "assigneeId");
        assignment.assigneeName = state.profiles.find(item => item.id === assignment.assigneeId)?.name
          || state.incidents.find(item => item.id === id && item.assigneeId === assignment.assigneeId)?.assigneeName
          || (state.user.uid === assignment.assigneeId ? state.user.name : assignment.assigneeId);
      }
      await store.reviewIncident(id, dataValue(data, "status"), dataValue(data, "note"), assignment);
    }
    if (type === "loan") {
      await store.addLoan({ id, ...values("equipmentId", "startDate", "dueDate", "purpose"), quantity: Number(data.get("quantity")) });
      filters["muon-tra"].status = "";
      location.hash = "#muon-tra";
    }
    if (type === "loan-review") await store.reviewLoan(id, dataValue(data, "status"), dataValue(data, "note"), dataValue(data, "condition"));
    const profile = values("name", "department", "contact");
    if (["profile", "account-create"].includes(type) && profile.name.length < 2) throw new Error("Họ và tên cần ít nhất 2 ký tự.");
    if (type === "profile") await store.saveProfile(profile, id);
    if (type === "role") await store.saveRole(id, dataValue(data, "role"), data.has("bookingAllowed"));
    if (type === "account-create") await store.createAccount(dataValue(data, "email"), profile, dataValue(data, "role"), data.has("bookingAllowed"));
    if (type === "change-password") {
      if (data.get("password") !== data.get("confirmation")) throw new Error("Hai mật khẩu bạn nhập chưa khớp.");
      await store.changePassword(data.get("current"), data.get("password"));
    }
    if (type === "booking-decision") await store.reviewBooking(id, dataValue(data, "status"), dataValue(data, "note"));
    dialog.close();
    showToast({
      room: "Đã lưu phòng học.", equipment: "Đã lưu thiết bị.", booking: "Đã gửi đơn đăng ký.",
      block: "Đã khóa các tiết đã chọn.", incident: "Đã gửi báo cáo sự cố.", "incident-review": "Đã cập nhật xử lý sự cố.",
      loan: "Đã gửi yêu cầu mượn.", "loan-review": "Đã cập nhật phiếu mượn.", profile: "Đã lưu hồ sơ.",
      role: "Đã cập nhật quyền.", "account-create": "Đã tạo tài khoản.", "change-password": "Đã đổi mật khẩu.",
      "booking-decision": dataValue(data, "status") === "cancelled" ? "Đã hủy đơn." : "Đã từ chối đơn.",
    }[type]);
  } catch (error) {
    if (type === "confirm-password" && ["auth/expired-action-code", "auth/invalid-action-code", "auth/user-disabled", "auth/user-not-found"].includes(error.code)) {
      resetCode = "";
      resetStep = "invalid";
      render();
      main.focus();
      return;
    }
    errorBox.textContent = formatError(error);
    errorBox.hidden = false;
  } finally {
    submitButton.disabled = false;
  }
}

async function runAction(target) {
  const { action, id } = target.dataset;
  if (action === "close") return dialog.close();
  if (action === "reload") return location.reload();
  if (!store) return;
  const calendar = filters["lich-su-dung"];
  const actions = {
    "booking-new": () => openBooking(1, id),
    "book-slot": () => openBooking(Number(id)),
    "room-edit": () => openRoom(id),
    "room-archive": () => confirmAction("Ngừng sử dụng phòng", "Phòng sẽ dừng nhận đăng ký mới. Các đơn đã duyệt vẫn được lưu để quản trị viên xử lý.", "room-archive-confirm", id, "Ngừng sử dụng"),
    "room-archive-confirm": () => complete(target, () => store.archiveRoom(id), "Đã ngừng sử dụng phòng."),
    "equipment-edit": () => openEquipment(id),
    "incident-new": () => openIncident(id),
    "room-incident": () => openIncident("", id),
    "incident-start": () => openIncidentReview(id, "repairing"),
    "incident-resolve": () => openIncidentReview(id, "resolved"),
    "report-export": () => exportReport(),
    "report-excel": () => exportReport("xlsx"),
    "loan-new": () => openLoan(id),
    "loan-detail": () => loanDetail(id),
    ...Object.fromEntries(["approved", "rejected", "cancelled", "borrowed", "returned"].map(status => [`loan-${status}`, () => openLoanReview(id, status)])),
    "profile-edit": () => openProfile(id || undefined),
    "role-edit": () => openRole(id),
    "account-new": openNewAccount,
    "password-change": openPasswordChange,
    "booking-detail": () => bookingDetail(id),
    "block-new": openBlock,
    "block-release": () => {
      const period = Number(id);
      return complete(target, () => store.blockRoom({ roomId: selectedRoom().id, date: calendar.date, start: period, end: period }, ""), "Đã mở khóa tiết.");
    },
    "equipment-delete": () => confirmAction("Xóa thiết bị", `Xóa thiết bị ${state.equipment.find(item => item.id === id)?.code || ""} khỏi danh mục?`, "delete-confirm", id, "Xóa thiết bị"),
    "delete-confirm": () => complete(target, () => store.deleteEquipment(id), "Đã xóa thiết bị."),
    "sign-in": openSignIn,
    "reset-password": openPasswordReset,
    "paste-reset-link": () => {
      resetStep = "paste";
      render();
      main.querySelector("#auth-reset-link")?.focus();
    },
    "verify-reset-link": verifyPasswordAction,
    "toggle-password": () => togglePassword(target),
    "demo-role": () => complete(target, () => store.signIn(id), "Đã đổi tài khoản demo."),
    "sign-out": () => complete(target, () => store.signOut(), "Đã đăng xuất."),
    "approve": () => confirmAction("Duyệt đơn đăng ký", "Các tiết của đơn này sẽ được giữ cho phòng đã chọn.", "approve-confirm", id, "Duyệt đơn", "primary"),
    "reject": () => openBookingDecision(id, "rejected"),
    "cancel": () => openBookingDecision(id, "cancelled"),
    "approve-confirm": () => complete(target, () => store.reviewBooking(id, "approved"), "Đã duyệt đơn và giữ lịch."),
    "choose-day": () => { calendar.date = id; render(); },
    "previous-day": () => { calendar.date = shiftDate(calendar.date, -1); render(); },
    "next-day": () => { calendar.date = shiftDate(calendar.date, 1); render(); },
    "previous-month": () => shiftCalendarMonth(-1),
    "next-month": () => shiftCalendarMonth(1),
    today: () => { calendar.date = dateKey(); render(); },
  };
  await actions[action]?.();
}

async function complete(target, work, message) {
  target.disabled = true;
  try {
    await work();
    if (dialog.open) dialog.close();
    showToast(message);
  } catch (error) {
    if (dialog.open) {
      let alert = dialog.querySelector(".action-error");
      if (!alert) {
        alert = document.createElement("p");
        alert.className = "action-error error";
        alert.setAttribute("role", "alert");
        dialog.querySelector(".dialog-actions").before(alert);
      }
      alert.textContent = formatError(error);
    } else {
      showToast(formatError(error));
    }
  } finally {
    target.disabled = false;
  }
}

function openSearch() {
  openDialog("Tìm phòng hoặc thiết bị", `<label>Tìm kiếm<input type="search" id="global-search" placeholder="Nhập mã hoặc tên…" autofocus></label>
    <div id="search-results" class="search-results"></div>`);
  searchResults("");
}

document.addEventListener("click", event => {
  const control = event.target.closest("[data-action]");
  if (control) void runAction(control).catch(error => showToast(formatError(error)));
  if (event.target.closest(".search-results a")) dialog.close();
});
document.addEventListener("submit", submit);
document.addEventListener("input", event => {
  const { target } = event;
  if (target.id === "global-search") searchResults(target.value);
  if (target.dataset.filter === "search") {
    filters[page].search = target.value;
    render();
  }
});
main.addEventListener("change", event => {
  const key = event.target.dataset.filter;
  if (key && key !== "search") {
    filters[page][key] = event.target.value || (key === "date" ? dateKey() : "");
    render();
  }
});
window.addEventListener("hashchange", changeRoute);
document.querySelector("#search-button").addEventListener("click", openSearch);
document.querySelector("#notification-button").addEventListener("click", () => { location.hash = "#thong-bao"; });
menu.addEventListener("click", () => setDrawer(backdrop.hidden));
backdrop.addEventListener("click", () => setDrawer(false));
document.addEventListener("keydown", event => {
  if (page !== "dang-nhap" && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    openSearch();
  }
  if (event.key === "Escape" && !backdrop.hidden) setDrawer(false);
});

preparePasswordAction();
readRoute();
render();
try {
  if (firebaseConfig) {
    const { createFirebaseStore } = await import("./firebase-store.js");
    store = await createFirebaseStore(firebaseConfig);
  } else {
    store = await createDemoStore();
  }
  store.subscribe(snapshot => {
    state = { ...state, ...snapshot };
    if (!resetStep) render();
  });
  if (resetCode) await verifyPasswordAction();
} catch (error) {
  state = { ...state, error, loading: false };
  if (resetStep === "checking") resetStep = "invalid";
  render();
}
