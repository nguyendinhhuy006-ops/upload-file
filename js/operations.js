import { dateKey, displayDate, periods } from "./model.js";

export const roles = { admin: "Quản trị viên", lecturer: "Giảng viên", student: "Sinh viên", facilities: "Nhân viên cơ sở vật chất", unassigned: "Chưa cấp quyền", disabled: "Đã khóa" };
export const roomTypes = ["Lý thuyết", "Thực hành", "Hội thảo", "Đa năng"];
export const loanStatuses = { pending: "Chờ duyệt", approved: "Chờ bàn giao", rejected: "Từ chối", borrowed: "Đang mượn", returned: "Đã trả", cancelled: "Đã hủy" };
export const returnConditions = { active: "Hoạt động tốt", maintenance: "Cần kiểm tra / sửa chữa", broken: "Hư hỏng" };

export function accessFromRole(data = {}) {
  if (data.disabled === true) return { role: "disabled", bookingAllowed: false };
  const role = data.admin === true ? "admin" : ["admin", "lecturer", "student", "facilities"].includes(data.role)
    ? data.role : data.member === true ? "lecturer" : "unassigned";
  return { role, bookingAllowed: role === "student" && data.bookingAllowed === true };
}

export const canOperate = user => ["admin", "facilities"].includes(user?.role);
export const canBook = user => ["admin", "lecturer", "member"].includes(user?.role) || (user?.role === "student" && user.bookingAllowed === true);
export const canBorrow = user => ["admin", "lecturer", "member"].includes(user?.role);
export const hasAccess = user => Boolean(user && !["unassigned", "disabled"].includes(user.role));
export const equipmentQuantity = item => Number(item?.quantity ?? 1);
export const committed = item => (item?.reserved || 0) + (item?.onLoan || 0);
export const availableEquipment = item => item?.status === "active" ? Math.max(0, equipmentQuantity(item) - committed(item)) : 0;

export function reportSummary(state, bookings) {
  const total = items => items.reduce((sum, item) => sum + equipmentQuantity(item), 0);
  const withStatus = status => state.equipment.filter(item => item.status === status);
  const approved = bookings.filter(item => item.status === "approved");
  return [
    ["Tổng số phòng", state.rooms.length],
    ["Tổng số thiết bị", total(state.equipment)],
    ["Thiết bị hoạt động tốt", total(withStatus("active"))],
    ["Thiết bị đang mượn", state.equipment.reduce((sum, item) => sum + (item.onLoan || 0), 0)],
    ["Thiết bị đang sửa chữa", total(withStatus("maintenance"))],
    ["Thiết bị hư hỏng", total(withStatus("broken"))],
    ["Thiết bị thanh lý", total(withStatus("retired"))],
    ["Lượt đăng ký trong kỳ", bookings.length],
    ["Lượt đã duyệt trong kỳ", approved.length],
    ["Số tiết đã duyệt trong kỳ", approved.reduce((sum, item) => sum + item.end - item.start + 1, 0)],
  ];
}

export function validateEquipmentChange(item, previous) {
  if (!Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 10000) throw new Error("Số lượng thiết bị phải từ 1 đến 10.000.");
  if (item.quantity < committed(previous)) throw new Error("Số lượng không thể nhỏ hơn số thiết bị đã giữ chỗ hoặc bàn giao.");
  if (committed(previous) && (item.roomId !== previous.roomId || item.status === "retired")) {
    throw new Error("Cần hoàn tất các phiếu mượn trước khi điều chuyển hoặc thanh lý thiết bị.");
  }
}

export function createLoan(input, item, user) {
  if (!canBorrow(user)) throw new Error("Tài khoản chưa được phép mượn thiết bị.");
  if (!Number.isInteger(input.quantity) || input.quantity < 1 || input.quantity > availableEquipment(item)) throw new Error("Số lượng yêu cầu vượt số thiết bị có thể mượn.");
  if (!validDate(input.startDate) || !validDate(input.dueDate) || input.startDate < dateKey() || input.dueDate < input.startDate) throw new Error("Kiểm tra ngày nhận và hạn trả thiết bị.");
  if (input.purpose.length < 3 || input.purpose.length > 160) throw new Error("Nhập mục đích mượn từ 3 đến 160 ký tự.");
  return { ...input, equipmentCode: item.code, equipmentName: item.name, roomId: item.roomId, ownerId: user.uid,
    ownerName: user.name, status: "pending", createdAt: Date.now(), history: [] };
}

function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function transitionLoan(loan, item, target, user, note = "", condition = "") {
  const operator = canOperate(user);
  const owner = user?.uid === loan.ownerId;
  const previous = loan.status;
  const transitions = { pending: ["approved", "rejected", "cancelled"], approved: ["borrowed", "cancelled"], borrowed: ["returned"] };
  if (!transitions[previous]?.includes(target) || !(operator || (owner && previous === "pending" && target === "cancelled"))) throw new Error("Bạn không có quyền chuyển phiếu sang trạng thái này.");
  if (note.length > 240 || (target === "rejected" && note.length < 3)) throw new Error("Nhập lý do từ chối và giữ ghi chú dưới 240 ký tự.");
  if (target === "returned" && !Object.hasOwn(returnConditions, condition)) throw new Error("Chọn tình trạng khi nhận lại thiết bị.");
  const changesStock = target === "approved" || previous === "approved" || previous === "borrowed";
  let stock;
  if (changesStock) {
    if (!item) throw new Error("Thiết bị không còn trong danh mục.");
    const quantity = loan.quantity;
    const reserved = (item.reserved || 0) + (target === "approved" ? quantity : previous === "approved" ? -quantity : 0);
    const onLoan = (item.onLoan || 0) + (target === "borrowed" ? quantity : target === "returned" ? -quantity : 0);
    if (target === "approved" && (availableEquipment(item) < quantity || loan.dueDate < dateKey())) throw new Error("Không còn đủ thiết bị hoặc phiếu đã quá hạn.");
    if (target === "borrowed" && item.status !== "active") throw new Error("Thiết bị chưa sẵn sàng để bàn giao.");
    if (reserved < 0 || onLoan < 0 || reserved + onLoan > equipmentQuantity(item)) throw new Error("Số liệu tồn chưa nhất quán.");
    stock = { reserved, onLoan };
    if (target === "returned" && condition !== "active") stock.status = condition;
  }
  const updatedAt = Date.now();
  const event = { status: target, by: user.uid, at: updatedAt, note, condition: target === "returned" ? condition : "" };
  return { update: { status: target, updatedAt, history: [...loan.history, event] }, stock };
}

export function roomUsage(room, slots, current = new Date()) {
  if (room.status !== "active") return room.status;
  const time = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(current);
  const minutes = value => value.split(":").reduce((hours, part) => hours * 60 + Number(part), 0);
  const minute = minutes(time);
  const day = slots[`${room.id}_${dateKey(current)}`] || {};
  if (periods.some((start, index) => day[index + 1] && minutes(start) <= minute && minute < minutes(start) + 45)) return "in-use";
  return periods.some((start, index) => day[index + 1] && minute < minutes(start)) ? "reserved" : "free";
}

export function loanAlerts(loans, today = dateKey()) {
  const recentReturns = new Map();
  for (const loan of loans) {
    if (loan.status !== "returned") continue;
    const returned = loan.history?.findLast(entry => entry.status === "returned");
    if (!returned || !Number.isFinite(returned.at) || !validDate(loan.dueDate)) continue;
    const date = dateKey(new Date(returned.at));
    if (date > today) continue;
    const returns = recentReturns.get(loan.ownerId) || [];
    returns.push({ at: returned.at, late: date > loan.dueDate });
    recentReturns.set(loan.ownerId, returns);
  }
  for (const returns of recentReturns.values()) returns.sort((a, b) => b.at - a.at);

  const dayNumber = value => Date.parse(`${value}T00:00:00Z`) / 86400000;
  return loans.flatMap(loan => {
    if (loan.status !== "borrowed" || !validDate(loan.dueDate)) return [];
    const days = dayNumber(loan.dueDate) - dayNumber(today);
    if (days < 0) return [{ loan, days, level: "overdue", label: `Quá hạn ${-days} ngày` }];
    if (days === 0) return [{ loan, days, level: "today", label: "Cần trả hôm nay" }];
    const history = (recentReturns.get(loan.ownerId) || []).slice(0, 20);
    const late = history.filter(record => record.late).length;
    // Beta(1, 1) prior smooths the observed late-return rate.
    if (days <= 7 && history.length >= 5 && (late + 1) / (history.length + 2) >= 0.5) {
      return [{ loan, days, level: "risk", label: "Có nguy cơ trả muộn", reason: `${late}/${history.length} lần trả gần đây trễ hạn` }];
    }
    return days <= 2 ? [{ loan, days, level: "soon", label: `Đến hạn sau ${days} ngày` }] : [];
  }).sort((a, b) => a.days - b.days || a.loan.dueDate.localeCompare(b.loan.dueDate));
}

export function notificationsFor(state) {
  const account = state.user;
  if (!account || !hasAccess(account)) return [];
  const today = dateKey();
  const rooms = new Map(state.rooms.map(room => [room.id, room]));
  const entries = [];
  for (const item of state.bookings.filter(item => item.ownerId === account.uid)) {
    if (item.status !== "pending") entries.push({ date: item.updatedAt || item.createdAt, label: "Đăng ký phòng", text: `${item.purpose} · ${displayDate(item.date)}`, status: item.status, href: "dang-ky" });
    const room = rooms.get(item.roomId);
    if (item.status === "approved" && item.date >= today && room?.status !== "active") {
      entries.push({ date: item.updatedAt || item.createdAt, label: "Thay đổi phòng", text: `${room?.name || item.roomId} hiện không hoạt động · ${displayDate(item.date)}`, href: "dang-ky" });
    }
  }
  for (const item of state.loans.filter(item => item.ownerId === account.uid)) {
    if (item.status !== "pending") entries.push({ date: item.updatedAt || item.createdAt, label: "Phiếu mượn", text: `${item.equipmentName} · ${loanStatuses[item.status]}`, href: "muon-tra" });
  }
  for (const { loan, label } of loanAlerts(state.loans.filter(item => item.ownerId === account.uid), today)) {
    entries.push({ date: loan.updatedAt || loan.createdAt, label, text: `${loan.equipmentName} · ${displayDate(loan.dueDate)}`, href: "muon-tra" });
  }
  for (const item of state.incidents) {
    if (item.maintenanceDate >= today && item.status !== "resolved" && (item.ownerId === account.uid || item.assigneeId === account.uid || account.role === "admin")) {
      entries.push({ date: item.updatedAt || item.createdAt, label: "Lịch bảo trì", text: `${item.equipmentName} · ${displayDate(item.maintenanceDate)}`, href: "su-co" });
    }
  }
  return entries.sort((a, b) => b.date - a.date);
}
