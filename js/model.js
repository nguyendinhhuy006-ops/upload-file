export const roomStatuses = { active: "Hoạt động", maintenance: "Bảo trì", archived: "Ngừng sử dụng" };
export const equipmentStatuses = { active: "Hoạt động tốt", broken: "Hư hỏng", maintenance: "Đang sửa chữa", retired: "Thanh lý" };
export const bookingStatuses = { pending: "Chờ duyệt", approved: "Đã duyệt", rejected: "Từ chối", cancelled: "Đã hủy" };
export const incidentStatuses = { open: "Mới báo", repairing: "Đang xử lý", resolved: "Đã xử lý" };
export const periods = ["07:00", "07:50", "08:40", "09:30", "10:20", "13:00", "13:50", "14:40", "15:30", "16:20"];

export function dateKey(date = new Date()) {
  const fields = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const values = Object.fromEntries(fields.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}

export function displayDate(key, long = false) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key || "")) return "—";
  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: "UTC",
    ...(long ? { weekday: "long", day: "numeric", month: "numeric", year: "numeric" } : { day: "2-digit", month: "2-digit" }),
  }).format(new Date(`${key}T00:00:00Z`));
}

export function shiftDate(key, days) {
  const date = new Date(`${key}T00:00:00+07:00`);
  date.setUTCDate(date.getUTCDate() + days);
  return dateKey(date);
}

export function periodLabel(booking) {
  return booking.start === booking.end ? `Tiết ${booking.start}` : `Tiết ${booking.start}–${booking.end}`;
}

export function slotKey(roomId, date) {
  return `${roomId}_${date}`;
}

export function coveredPeriods({ start, end }) {
  return Array.from({ length: end - start + 1 }, (_, index) => String(start + index));
}

function validateTimeRange({ date, start, end }) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < dateKey()) throw new Error("Chọn ngày sử dụng từ hôm nay trở đi.");
  const parsed = new Date(`${date}T00:00:00+07:00`);
  if (Number.isNaN(parsed.getTime()) || dateKey(parsed) !== date) throw new Error("Ngày sử dụng không hợp lệ.");
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 1 || end > periods.length || end < start) {
    throw new Error("Khoảng tiết phải nằm trong tiết 1 đến tiết 10.");
  }
}

export function validateBooking(booking, room, slots, blocks = {}) {
  if (room?.status !== "active") throw new Error("Phòng này hiện chưa nhận đăng ký.");
  validateTimeRange(booking);
  if (booking.purpose.length < 3 || booking.purpose.length > 160) throw new Error("Nhập mục đích sử dụng từ 3 đến 160 ký tự.");
  if (coveredPeriods(booking).some(period => blocks[period])) throw new Error("Phòng tạm khóa trong khoảng tiết này.");
  if (coveredPeriods(booking).some(period => slots[period])) throw new Error("Phòng đã có lịch trong khoảng tiết này.");
}

export function changeBooking(booking, status, slots, actor, room, blocks = {}, note = "") {
  const admin = actor?.role === "admin";
  const own = actor?.uid === booking.ownerId;
  const canReview = booking.status === "pending" && admin && ["approved", "rejected"].includes(status);
  const canCancel = status === "cancelled" && ((booking.status === "pending" && (own || admin)) || (booking.status === "approved" && admin));
  if (!canReview && !canCancel) throw new Error("Không thể cập nhật trạng thái đơn này.");
  if (status === "rejected" && note.trim().length < 3) throw new Error("Nhập lý do từ chối.");
  if (note.length > 240) throw new Error("Ghi chú tối đa 240 ký tự.");
  const nextSlots = { ...slots };
  if (status === "approved") {
    validateBooking(booking, room, slots, blocks);
    for (const period of coveredPeriods(booking)) nextSlots[period] = booking.id;
  }
  if (booking.status === "approved" && status === "cancelled") {
    for (const period of coveredPeriods(booking)) {
      if (nextSlots[period] === booking.id) delete nextSlots[period];
    }
  }
  const updatedAt = Date.now();
  const action = { by: actor.uid, at: updatedAt, note: note.trim() };
  const history = status === "cancelled" ? { cancellation: action } : { review: action };
  return { booking: { ...booking, ...history, status, updatedAt }, slots: nextSlots };
}

export function changeRoomBlock(current, range, slots, actor, reason) {
  if (actor?.role !== "admin") throw new Error("Chỉ quản trị viên có thể khóa hoặc mở tiết.");
  validateTimeRange(range);
  const next = { ...current };
  const keys = coveredPeriods(range);
  if (reason) {
    if (reason.trim().length < 3 || reason.length > 120) throw new Error("Nhập lý do khóa từ 3 đến 120 ký tự.");
    if (keys.some(key => slots[key])) throw new Error("Có đơn đã duyệt trong khoảng này. Hãy xử lý đơn trước khi khóa phòng.");
    const block = { reason: reason.trim(), by: actor.uid, at: Date.now() };
    for (const key of keys) next[key] = block;
  } else {
    for (const key of keys) delete next[key];
  }
  return next;
}

export function newIncident(incident, equipment, user, room) {
  if (!user) throw new Error("Bạn cần đăng nhập để báo sự cố.");
  if (!equipment && !room) throw new Error("Đối tượng báo sự cố không còn trong danh mục.");
  if (incident.description.length < 5 || incident.description.length > 480) throw new Error("Nhập mô tả sự cố từ 5 đến 480 ký tự.");
  return {
    ...incident, ownerId: user.uid, ownerName: user.name, equipmentName: (equipment || room).name,
    equipmentCode: (equipment || room).code, roomId: room?.id || equipment.roomId, status: "open", createdAt: Date.now(),
  };
}

export function changeIncident(incident, status, note, user, assignment = {}) {
  const allowed = { open: ["repairing", "resolved"], repairing: ["repairing", "resolved"], resolved: [] };
  if (!["admin", "facilities"].includes(user?.role) || !allowed[incident.status]?.includes(status)) throw new Error("Không thể chuyển trạng thái sự cố này.");
  if (note.length > 480 || (status === "resolved" && note.length < 5)) throw new Error("Nhập kết quả xử lý từ 5 đến 480 ký tự khi đóng sự cố.");
  const maintenanceDate = assignment.maintenanceDate ?? incident.maintenanceDate ?? "";
  if (maintenanceDate && maintenanceDate !== incident.maintenanceDate) {
    const date = new Date(`${maintenanceDate}T12:00:00+07:00`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(maintenanceDate) || Number.isNaN(date.getTime()) || dateKey(date) !== maintenanceDate || maintenanceDate < dateKey()) {
      throw new Error("Ngày bảo trì không hợp lệ.");
    }
  }
  const update = {
    status, note, handledBy: user.uid, updatedAt: Date.now(), maintenanceDate,
    assigneeId: assignment.assigneeId || incident.assigneeId || user.uid,
    assigneeName: assignment.assigneeName || incident.assigneeName || user.name || "",
  };
  return { ...update, history: [...(incident.history || []), update] };
}

export function reportRows(bookings, rooms, from, to, status = "") {
  if (!from || !to || from > to) return [];
  const roomById = new Map(rooms.map(room => [room.id, room]));
  return bookings.filter(item => item.date >= from && item.date <= to && (!status || item.status === status))
    .sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start)
    .map(booking => ({ ...booking, code: roomById.get(booking.roomId)?.code || booking.roomId }));
}

export function csvRow(fields) {
  return fields.map(field => {
    const value = String(field ?? "");
    const safe = /^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/.test(value) ? `'${value}` : value;
    return `"${safe.replaceAll('"', '""')}"`;
  }).join(",");
}

export const demoAccounts = {
  admin: { uid: "demo-admin", name: "Quản trị viên", role: "admin", email: "admin@demo.local" },
  member: { uid: "demo-member", name: "Minh Anh", role: "member", email: "minhanh@demo.local" },
  student: { uid: "demo-student", name: "Sinh viên demo", role: "student", email: "student@demo.local" },
  facilities: { uid: "demo-facilities", name: "Nhân viên Cơ sở vật chất", role: "facilities", email: "facilities@demo.local" },
};

export function createDemoData() {
  const rooms = [
    { id: "a101", code: "A101", name: "Phòng học A101", building: "Nhà A", capacity: 45, status: "active", type: "Lý thuyết" },
    { id: "b204", code: "B204", name: "Phòng thực hành B204", building: "Nhà B", capacity: 32, status: "active", type: "Thực hành" },
    { id: "a305", code: "A305", name: "Phòng học A305", building: "Nhà A", capacity: 55, status: "active", type: "Lý thuyết" },
    { id: "c102", code: "C102", name: "Phòng hội thảo C102", building: "Nhà C", capacity: 70, status: "active", type: "Hội thảo" },
    { id: "b301", code: "B301", name: "Phòng đa năng B301", building: "Nhà B", capacity: 50, status: "maintenance", type: "Đa năng" },
    { id: "a202", code: "A202", name: "Phòng học A202", building: "Nhà A", capacity: 48, status: "active", type: "Lý thuyết" },
  ];
  const equipment = [
    ["tb01", "TB-001", "Máy chiếu Epson", "Máy chiếu", "a101", "active"],
    ["tb02", "TB-002", "Bộ máy tính Dell", "Máy tính", "b204", "active"],
    ["tb03", "TB-003", "Màn hình tương tác", "Màn hình", "a305", "active"],
    ["tb04", "TB-004", "Hệ thống âm thanh", "Âm thanh", "c102", "active"],
    ["tb05", "TB-005", "Máy chiếu BenQ", "Máy chiếu", "b301", "maintenance"],
    ["tb06", "TB-006", "Micro không dây", "Âm thanh", "c102", "broken"],
    ["tb07", "TB-007", "Camera hội họp", "Camera", "a202", "active"],
    ["tb08", "TB-008", "Bộ phát Wi-Fi", "Mạng", "b204", "active"],
  ].map(([id, code, name, type, roomId, status]) => ({ id, code, name, type, roomId, status, imageUrl: "" }));
  const today = dateKey();
  const tomorrow = shiftDate(today, 1);
  const bookings = [
    ["bk01", "a101", today, 1, 2, "Thiết kế và phát triển ứng dụng web", "Nguyễn Minh Anh", "demo-member", "approved"],
    ["bk02", "b204", today, 3, 4, "Thực hành lập trình", "Trần Hoàng Nam", "demo-nam", "approved"],
    ["bk03", "c102", today, 7, 8, "Sinh hoạt câu lạc bộ", "Lê Thu Hà", "demo-ha", "pending"],
    ["bk04", "a305", tomorrow, 1, 2, "Ôn tập theo nhóm", "Nguyễn Minh Anh", "demo-member", "pending"],
    ["bk05", "a202", tomorrow, 6, 7, "Báo cáo thực hành", "Trần Hoàng Nam", "demo-nam", "pending"],
  ].map(([id, roomId, date, start, end, purpose, ownerName, ownerId, status], index) => ({
    id, roomId, date, start, end, purpose, ownerName, ownerId, status, createdAt: Date.now() - index * 600000,
  }));
  const slots = {};
  for (const booking of bookings.filter(item => item.status === "approved")) {
    const key = slotKey(booking.roomId, booking.date);
    slots[key] ||= {};
    for (const period of coveredPeriods(booking)) slots[key][period] = booking.id;
  }
  return { rooms, equipment, bookings, slots };
}
