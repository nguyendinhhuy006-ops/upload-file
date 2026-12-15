import assert from "node:assert/strict";
import test from "node:test";
import { accessFromRole, availableEquipment, canBook, canBorrow, createLoan, loanAlerts, roomUsage, transitionLoan, validateEquipmentChange } from "../js/operations.js";
import { dateKey, shiftDate } from "../js/model.js";

const lecturer = { uid: "teacher", role: "lecturer", name: "Giảng viên" };
const staff = { uid: "staff", role: "facilities" };
const today = dateKey();
const base = { id: "asset", code: "T01", status: "active", name: "Máy chiếu", roomId: "room", quantity: 3 };
const request = { equipmentId: base.id, quantity: 2, startDate: today, dueDate: shiftDate(today, 1), purpose: "Dạy thực hành" };

test("quyền đăng ký và mượn tương thích với vai trò cũ, sinh viên cần được cấp quyền", () => {
  assert.equal(accessFromRole({ admin: true }).role, "admin");
  assert.equal(accessFromRole({ member: true }).role, "lecturer");
  assert.equal(accessFromRole({ role: "admin", disabled: true }).role, "disabled");
  assert.equal(canBook({ role: "student" }), false);
  assert.equal(canBook({ role: "student", bookingAllowed: true }), true);
  assert.equal(canBorrow({ role: "student", bookingAllowed: true }), false);
});

test("một phiếu mượn đi qua giữ chỗ, bàn giao, trả và lưu tình trạng", () => {
  let item = { ...base };
  let loan = createLoan(request, item, lecturer);
  for (const step of ["approved", "borrowed", "returned"]) {
    const { update, stock } = transitionLoan(loan, item, step, staff, "", step === "returned" ? "maintenance" : "");
    loan = { ...loan, ...update };
    item = { ...item, ...stock };
    assert.equal(item.onLoan, step === "borrowed" ? 2 : 0);
    assert.equal(item.reserved, step === "approved" ? 2 : 0);
  }
  assert.deepEqual(loan.history.map(entry => entry.status), ["approved", "borrowed", "returned"]);
  assert.equal(item.status, "maintenance");
  assert.equal(availableEquipment(item), 0);
});

test("phiếu tranh chấp, chuyển phòng có thiết bị đang mượn và thao tác vượt quyền bị chặn", () => {
  const loan = createLoan(request, base, lecturer);
  const { stock } = transitionLoan(loan, base, "approved", staff);
  const reserved = { ...base, ...stock };
  assert.throws(() => transitionLoan(loan, reserved, "approved", staff), /Không còn đủ/);
  assert.throws(() => transitionLoan(loan, base, "approved", lecturer), /không có quyền/);
  assert.throws(() => validateEquipmentChange({ ...reserved, roomId: "different" }, reserved), /điều chuyển/);
  assert.throws(() => createLoan({ ...request, startDate: "2099-02-30" }, base, lecturer), /ngày nhận/);
});

test("trạng thái phòng theo giờ Việt Nam và lịch đã duyệt", () => {
  const room = { id: "room", status: "active" };
  const at = new Date("2026-12-16T07:20:00+07:00");
  assert.equal(roomUsage(room, { "room_2026-12-16": { 1: "a" } }, at), "in-use");
  assert.equal(roomUsage(room, { "room_2026-12-16": { 2: "a" } }, at), "reserved");
  assert.equal(roomUsage(room, {}, at), "free");
});

test("cảnh báo hạn trả ưu tiên hạn thực tế và chỉ ước tính khi đủ lịch sử của người mượn", () => {
  const date = "2026-12-16";
  const active = (id, days, ownerId = lecturer.uid) => ({
    id, ownerId, status: "borrowed", dueDate: shiftDate(date, days),
  });
  const history = Array.from({ length: 5 }, (_, index) => ({
    ...active(`returned-${index}`, -4), status: "returned",
    history: [{ status: "returned", at: Date.parse(index < 3 ? "2026-12-13T01:00:00Z" : "2026-12-12T01:00:00Z") }],
  }));
  const loans = [
    active("risk", 5), active("overdue", -1), active("today", 0), active("soon", 2, "another"),
    active("insufficient-history", 5, "another"), { ...active("pending", -1), status: "pending" },
  ];
  assert.deepEqual(loanAlerts(loans, date).map(alert => alert.level), ["overdue", "today", "soon"]);
  assert.deepEqual(loanAlerts([...loans, ...history], date).map(alert => [alert.loan.id, alert.level]), [
    ["overdue", "overdue"], ["today", "today"], ["soon", "soon"], ["risk", "risk"],
  ]);
});
