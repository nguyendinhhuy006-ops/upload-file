import assert from "node:assert/strict";
import test from "node:test";
import { changeBooking, changeIncident, changeRoomBlock, csvRow, dateKey, demoAccounts, newIncident, reportRows, shiftDate, validateBooking } from "../js/model.js";

const date = shiftDate(dateKey(), 1);
const room = { id: "a101", status: "active" };
const booking = { id: "first", roomId: room.id, date, start: 2, end: 3, purpose: "Học nhóm", ownerId: demoAccounts.member.uid, status: "pending" };

test("duyệt giữ đúng các tiết, từ chối trùng và cho phép tiết liền kề", () => {
  const approved = changeBooking(booking, "approved", {}, demoAccounts.admin, room);
  assert.deepEqual(approved.slots, { 2: "first", 3: "first" });
  assert.throws(() => changeBooking({ ...booking, id: "second", start: 3, end: 4 }, "approved", approved.slots, demoAccounts.admin, room), /đã có lịch/);
  assert.doesNotThrow(() => validateBooking({ ...booking, start: 4, end: 4 }, room, approved.slots));
});

test("hủy đơn đã duyệt giải phóng tiết của đơn và giữ nguyên tiết khác", () => {
  const approved = { ...booking, status: "approved" };
  const cancelled = changeBooking(approved, "cancelled", { 2: "first", 3: "first", 4: "other" }, demoAccounts.admin, room);
  assert.equal(cancelled.booking.status, "cancelled");
  assert.deepEqual(cancelled.slots, { 4: "other" });
  assert.doesNotThrow(() => validateBooking(booking, room, cancelled.slots));
});

test("thành viên chỉ hủy được đơn chờ duyệt của mình", () => {
  assert.throws(() => changeBooking(booking, "approved", {}, demoAccounts.member, room), /Không thể/);
  assert.throws(() => changeBooking({ ...booking, ownerId: "other" }, "cancelled", {}, demoAccounts.member, room), /Không thể/);
  assert.throws(() => changeBooking({ ...booking, status: "approved" }, "cancelled", {}, demoAccounts.member, room), /Không thể/);
  assert.equal(changeBooking(booking, "cancelled", {}, demoAccounts.member, room).booking.status, "cancelled");
});

test("validation từ chối ngày không tồn tại, khoảng tiết ngược và phòng bảo trì", () => {
  assert.throws(() => validateBooking({ ...booking, date: "2099-02-30" }, room, {}), /không hợp lệ/);
  assert.throws(() => validateBooking({ ...booking, start: 4, end: 3 }, room, {}), /Khoảng tiết/);
  assert.throws(() => validateBooking(booking, { ...room, status: "maintenance" }, {}), /chưa nhận/);
});

test("tiết đã khóa chặn đăng ký và duyệt, mở khóa chỉ tác động tiết được chọn", () => {
  const blocks = changeRoomBlock({}, booking, {}, demoAccounts.admin, "Bảo dưỡng");
  assert.throws(() => validateBooking(booking, room, {}, blocks), /tạm khóa/);
  assert.throws(() => changeBooking(booking, "approved", {}, demoAccounts.admin, room, blocks), /tạm khóa/);
  assert.throws(() => changeRoomBlock(blocks, booking, { 2: "approved" }, demoAccounts.admin, "Bảo dưỡng"), /Có đơn đã duyệt/);
  assert.deepEqual(Object.keys(changeRoomBlock(blocks, { ...booking, end: 2 }, {}, demoAccounts.admin, "")).sort(), ["3"]);
});

test("quyết định có lý do và người xử lý, hủy sau khi duyệt giữ lịch sử cũ", () => {
  assert.throws(() => changeBooking(booking, "rejected", {}, demoAccounts.admin, room), /lý do/);
  const approved = changeBooking(booking, "approved", {}, demoAccounts.admin, room);
  const cancelled = changeBooking(approved.booking, "cancelled", approved.slots, demoAccounts.admin, room, {}, "Đổi phòng");
  assert.equal(cancelled.booking.review.by, demoAccounts.admin.uid);
  assert.equal(cancelled.booking.cancellation.note, "Đổi phòng");
});

test("phiếu sự cố giữ thông tin thiết bị và chỉ quản trị viên mới đóng được", () => {
  const equipment = { name: "Máy chiếu", code: "PJ01", roomId: room.id };
  const incident = newIncident({ equipmentId: "pj01", description: "Không có tín hiệu" }, equipment, demoAccounts.member);
  assert.equal(incident.equipmentCode, equipment.code);
  assert.equal(incident.ownerId, demoAccounts.member.uid);
  assert.throws(() => changeIncident(incident, "resolved", "Đã sửa cáp", demoAccounts.member), /Không thể/);
  assert.throws(() => changeIncident(incident, "resolved", "", demoAccounts.admin), /kết quả xử lý/);
  const repairing = changeIncident(incident, "repairing", "Đang kiểm tra", demoAccounts.admin);
  assert.equal(repairing.status, "repairing");
  assert.equal(changeIncident({ ...incident, ...repairing }, "resolved", "Đã thay cáp", demoAccounts.admin).status, "resolved");
});

test("báo cáo lọc ngày và trạng thái, CSV giữ tiếng Việt và vô hiệu hóa công thức", () => {
  const rows = reportRows([booking, { ...booking, id: "second", date: shiftDate(date, 1), status: "approved" }], [{ ...room, code: "A101" }], date, date, "pending");
  assert.deepEqual(rows.map(item => [item.id, item.code]), [["first", "A101"]]);
  assert.equal(csvRow(["phòng", 'ghi "chú"', " =1+1"]), '"phòng","ghi ""chú""","\' =1+1"');
});
