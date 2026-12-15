import { bookingStatuses, dateKey, displayDate, equipmentStatuses, incidentStatuses, periodLabel, periods, reportRows, roomStatuses, shiftDate, slotKey } from "./model.js";
import { availableEquipment, canBook as canBookUser, canBorrow, canOperate, equipmentQuantity, hasAccess, loanAlerts, loanStatuses, notificationsFor, reportSummary, roles, roomUsage } from "./operations.js";

export const titles = {
  "tong-quan": "Tổng quan",
  "phong-hoc": "Phòng học",
  "chi-tiet-phong": "Chi tiết phòng học",
  "thiet-bi": "Thiết bị",
  "lich-su-dung": "Lịch sử dụng",
  "dang-ky": "Đăng ký sử dụng",
  "xet-duyet": "Xét duyệt phòng",
  "muon-tra": "Mượn và trả thiết bị",
  "su-co": "Sự cố thiết bị",
  "bao-cao": "Báo cáo",
  "thong-bao": "Thông báo",
  "quan-ly-tai-khoan": "Quản lý tài khoản",
  "tai-khoan": "Thông tin cá nhân",
};

export const escape = value => String(value ?? "").replace(/[&<>"']/g, character => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[character]);
export const icon = name => `<i data-lucide="${name}" aria-hidden="true"></i>`;
export const normalize = value => String(value ?? "").toLocaleLowerCase("vi").normalize("NFD").replace(/\p{Diacritic}/gu, "").replaceAll("đ", "d").trim();
export const matches = (query, ...fields) => normalize(fields.join(" ")).includes(normalize(query));
export const options = (values, selected) => Object.entries(values).map(([key, value]) => `<option value="${escape(key)}"${String(selected) === key ? " selected" : ""}>${escape(value)}</option>`).join("");
export const empty = message => `<p class="empty">${escape(message)}</p>`;

export function button(label, name, { id = "", symbol = "", style = "", disabled = false } = {}) {
  return `<button class="btn ${style}" type="button" data-action="${name}" data-id="${escape(id)}"${disabled ? " disabled" : ""}>${symbol ? icon(symbol) : ""}${escape(label)}</button>`;
}

function pill(label, style) {
  return `<span class="pill ${style}">${escape(label)}</span>`;
}

function pageHead(title, description, action = "") {
  return `<div class="page-head"><div><h1>${title}</h1><p>${description}</p></div>${action}</div>`;
}

function panelHead(title, description, href, linkLabel) {
  return `<div class="panel-head"><div><h2>${title}</h2><p>${description}</p></div>
    ${href ? `<a href="#${href}">${linkLabel} ${icon("arrow-right")}</a>` : ""}</div>`;
}

export function activity(bookings, rooms) {
  const types = { approved: ["check", "green"], pending: ["clock-3", "amber"], cancelled: ["x", "red"], rejected: ["x", "red"] };
  const entries = [...bookings].sort((a, b) => (b.updatedAt || b.createdAt) - (a.updatedAt || a.createdAt)).slice(0, 4);
  if (!entries.length) return empty("Chưa có hoạt động đăng ký.");
  return `<ul class="activity">${entries.map(booking => {
    const [symbol, tone] = types[booking.status];
    const room = rooms.find(item => item.id === booking.roomId);
    return `<li><span class="item-icon ${tone}">${icon(symbol)}</span><div class="item-copy">
      <strong>${escape(bookingStatuses[booking.status])} · ${escape(room?.code || "Phòng học")}</strong>
      <small>${escape(booking.purpose)} · ${displayDate(booking.date)}</small>
      </div></li>`;
  }).join("")}</ul>`;
}

function stat(label, count, description, symbol, tone, href) {
  return `<a class="stat" href="#${href}"><span class="stat-icon ${tone}">${icon(symbol)}</span><span>
    <span class="stat-label">${label}</span><strong>${count}</strong><small>${description}</small></span></a>`;
}

function dashboard(state) {
  const { rooms, equipment, bookings, slots, user } = state;
  const today = dateKey();
  const schedule = bookings.filter(item => item.date === today && ["approved", "pending"].includes(item.status)).sort((a, b) => a.start - b.start);
  const allActive = rooms.filter(room => room.status === "active").length;
  const approvedToday = new Set(Object.entries(slots).filter(([key]) => key.endsWith(`_${today}`)).flatMap(([, value]) => Object.values(value))).size;
  const rows = schedule.map(booking => {
    const room = rooms.find(item => item.id === booking.roomId);
    return `<tr><td><div class="room-cell"><span class="item-icon sky">${icon("door-open")}</span><span><strong>${escape(room?.code || "—")}</strong><small class="desktop-room-name">${escape(room?.name || "Phòng học")}</small><small class="mobile-purpose">${escape(booking.purpose)}</small></span></div></td>
      <td><strong>${periodLabel(booking)}</strong><small>${periods[booking.start - 1]}</small></td>
      <td class="today-purpose">${escape(booking.purpose)}</td><td>${pill(bookingStatuses[booking.status], booking.status === "approved" ? "green" : "amber")}</td></tr>`;
  }).join("");
  return `${pageHead("Tổng quan", "Theo dõi phòng học, thiết bị và lịch đăng ký sử dụng.", `<span class="date-chip">${icon("calendar-days")}${displayDate(today, true)}</span>`)}
    <section class="hero" aria-labelledby="hero-title">
      <div class="hero-content">
        <div class="hero-kicker">${icon("building-2")} CƠ SỞ VẬT CHẤT</div>
        <h2 id="hero-title">Quản lý phòng học<br>và thiết bị</h2>
        <p>Kiểm tra lịch trống, đăng ký phòng và theo dõi tình trạng thiết bị.</p>
        <div class="hero-buttons">
          ${button("Đăng ký phòng", "booking-new", { symbol: "plus", style: "primary" })}
          <a class="btn secondary" href="#lich-su-dung">${icon("calendar-days")} Xem lịch sử dụng</a>
        </div>
      </div>
    </section>
    <div class="stat-grid">
      ${stat("Tổng số phòng", rooms.length, `${allActive} phòng hoạt động`, "building-2", "sky", "phong-hoc")}
      ${stat("Thiết bị hoạt động", equipment.filter(item => item.status === "active").length, `Trong ${equipment.length} thiết bị`, "monitor", "blue", "thiet-bi")}
      ${stat("Lịch hôm nay", approvedToday, "Đăng ký đã duyệt", "calendar-check", "green", "lich-su-dung")}
      ${stat("Chờ duyệt", bookings.filter(item => item.status === "pending").length, user?.role === "admin" ? "Đơn cần xử lý" : "Đơn của bạn", "clock-3", "amber", "dang-ky")}
    </div>
    <div class="dashboard-grid">
      <section class="panel">
        ${panelHead("Lịch sử dụng hôm nay", "Các đăng ký phòng trong ngày", "lich-su-dung", "Xem lịch")}
        ${rows ? `<div class="table-wrap"><table><thead><tr><th>Phòng</th><th>Ca học</th><th class="today-purpose">Mục đích</th><th>Trạng thái</th></tr></thead><tbody>${rows}</tbody></table></div>` : empty("Chưa có đơn hiển thị hôm nay. Mở Lịch sử dụng để kiểm tra tất cả khung giờ.")}
      </section>
      <section class="panel">
        ${panelHead("Hoạt động gần đây", "Cập nhật đăng ký sử dụng", "dang-ky", "Xem đơn")}
        ${activity(bookings, rooms)}
      </section>
    </div>`;
}

export function safeImage(src) {
  if (/^data:image\/(?:jpeg|png|webp);base64,[a-z\d+/=]+$/i.test(src || "")) return src;
  try {
    const url = new URL(src);
    if (url.protocol === "https:" && url.hostname === "firebasestorage.googleapis.com") return url.href;
  } catch {}
  return "";
}

function catalog(state, filter, isRoom) {
  const canEdit = isRoom ? state.user?.role === "admin" : canOperate(state.user);
  const items = isRoom ? state.rooms : state.equipment;
  const statuses = isRoom ? roomStatuses : equipmentStatuses;
  const rooms = Object.fromEntries(state.rooms.map(room => [room.id, room.code]));
  const period = isRoom ? Number(filter.period) : 0;
  const availableForPeriod = room => {
    const key = slotKey(room.id, filter.date);
    return room.status === "active" && !state.slots[key]?.[period] && !state.blocks[key]?.[period];
  };
  const ordered = [...items].sort((a, b) => a.code.localeCompare(b.code, "vi", { numeric: true }) * (filter.sort === "desc" ? -1 : 1));
  const visible = ordered.filter(item => matches(filter.search, item.name, item.code, item.type, item.building, item.location, rooms[item.roomId])
    && (!filter.status || item.status === filter.status) && (!filter.category || item.type === filter.category)
    && (!filter.place || (isRoom ? item.building : item.roomId) === filter.place)
    && (!period || availableForPeriod(item)));
  const description = isRoom ? "Tra cứu sức chứa, vị trí và tình trạng các phòng." : "Theo dõi thiết bị theo phòng và tình trạng sử dụng.";
  const newAction = isRoom ? "room-edit" : "equipment-edit";
  const values = items => Object.fromEntries([...new Set(items.filter(Boolean))].sort((a, b) => a.localeCompare(b, "vi")).map(item => [item, item]));
  const places = isRoom ? values(items.map(item => item.building)) : rooms;
  return `${pageHead(isRoom ? "Phòng học" : "Thiết bị", description, canEdit ? button(isRoom ? "Thêm phòng" : "Thêm thiết bị", newAction, { symbol: "plus", style: "primary" }) : "")}
    <div class="toolbar">
      <input type="search" data-filter="search" aria-label="Tìm trong danh mục" placeholder="${isRoom ? "Tìm mã, tên hoặc tòa nhà…" : "Tìm mã, tên hoặc phòng…"}" value="${escape(filter.search)}">
      <select data-filter="status" aria-label="Trạng thái">${options({ "": "Mọi trạng thái", ...statuses }, filter.status)}</select>
      <select data-filter="category" aria-label="Loại">${options({ "": "Mọi loại", ...values(items.map(item => item.type)) }, filter.category)}</select>
      <select data-filter="place" aria-label="Vị trí">${options({ "": isRoom ? "Mọi tòa nhà" : "Mọi phòng", ...places }, filter.place)}</select>
      <select data-filter="sort" aria-label="Thứ tự sắp xếp">${options({ asc: "Mã tăng dần", desc: "Mã giảm dần" }, filter.sort)}</select>
    </div>
    ${isRoom ? `<div class="toolbar">
      <label>Ngày tra cứu <input type="date" data-filter="date" value="${escape(filter.date)}"></label>
      <label>Tiết còn trống <select data-filter="period">${options({
        "": "Mọi tiết", ...Object.fromEntries(periods.map((time, index) => [index + 1, `Tiết ${index + 1} · ${time}`])),
      }, filter.period)}</select></label>
    </div>` : ""}
    ${visible.length ? `<div class="catalog">${visible.map(item => {
      const image = !isRoom ? safeImage(item.imageUrl) : "";
      const usage = isRoom ? roomUsage(item, state.slots) : item.status === "active" && item.onLoan ? "borrowed" : item.status;
      const label = { free: "Phòng trống", reserved: "Đã được đăng ký", "in-use": "Đang sử dụng", borrowed: "Đang được mượn" }[usage] || statuses[item.status];
      const tone = ["free", "active"].includes(usage) ? "green" : ["reserved", "in-use", "borrowed"].includes(usage) ? "sky" : usage === "maintenance" ? "amber" : "red";
      return `<article class="catalog-card">
        <div class="catalog-top"><span class="item-icon ${isRoom ? "sky" : "blue"}">${icon(isRoom ? "door-open" : "monitor")}</span>${pill(label, tone)}</div>
        ${image ? `<img class="equipment-image" src="${escape(image)}" alt="${escape(item.name)}" loading="lazy">` : !isRoom && item.imageVersion
          ? `<img class="equipment-image" data-equipment-image="${escape(item.id)}" data-image-version="${escape(item.imageVersion)}" alt="${escape(item.name)}" hidden>` : ""}
        <h2>${escape(item.name)}</h2>
        <p>${escape(item.code)} · ${escape(item.type)}</p>
        <p>${isRoom ? `${escape(item.building)}${item.floor ? ` · Tầng ${escape(item.floor)}` : ""} · ${item.capacity} chỗ` : `Phòng ${escape(rooms[item.roomId] || "—")} · ${availableEquipment(item)}/${equipmentQuantity(item)} có thể mượn`}</p>
        <div class="catalog-actions">
          ${isRoom ? `<a class="btn compact" href="#lich-su-dung?room=${encodeURIComponent(item.id)}">${icon("calendar-days")} Xem lịch</a>` : ""}
          ${isRoom ? `<a class="btn compact" href="#chi-tiet-phong?room=${encodeURIComponent(item.id)}">Chi tiết phòng</a>` : `<a class="btn compact" href="#muon-tra?equipment=${encodeURIComponent(item.id)}">Lịch sử mượn</a>`}
          ${!isRoom && canBorrow(state.user) && availableEquipment(item) ? button("Mượn", "loan-new", { id: item.id, style: "compact primary" }) : ""}
          ${canEdit ? button("Sửa", newAction, { id: item.id, symbol: "pencil", style: "compact" }) : ""}
          ${isRoom && canEdit && item.status !== "archived" ? button("Ngừng sử dụng", "room-archive", { id: item.id, style: "compact danger" }) : ""}
          ${!isRoom && canEdit ? button("Xóa", "equipment-delete", { id: item.id, symbol: "trash-2", style: "compact danger" }) : ""}
          ${!isRoom && state.user ? button("Báo sự cố", "incident-new", { id: item.id, symbol: "wrench", style: "compact" }) : ""}
        </div>
      </article>`;
    }).join("")}</div>` : empty("Không có kết quả phù hợp.")}`;
}

function calendar(state, filter) {
  const rooms = [...state.rooms].sort((a, b) => a.code.localeCompare(b.code, "vi", { numeric: true }));
  if (!rooms.length) return `${pageHead("Lịch sử dụng", "Kiểm tra các tiết còn trống theo phòng và ngày.")}${empty("Chưa có phòng học để hiển thị lịch.")}`;
  const room = rooms.find(item => item.id === filter.room) || rooms[0];
  const key = slotKey(room.id, filter.date);
  const day = state.slots[key] || {};
  const blocks = state.blocks[key] || {};
  const canBook = room.status === "active" && filter.date >= dateKey();
  const blockRows = Object.entries(blocks);
  const weekOffset = (new Date(`${filter.date}T12:00:00Z`).getUTCDay() + 6) % 7;
  const monday = shiftDate(filter.date, -weekOffset);
  const monthStart = filter.date.slice(0, 7) + "-01";
  const monthDate = new Date(`${monthStart}T12:00:00Z`);
  const monthOffset = (monthDate.getUTCDay() + 6) % 7;
  const gridStart = filter.view === "month" ? shiftDate(monthStart, -monthOffset) : monday;
  const days = Array.from({ length: filter.view === "month" ? 42 : 7 }, (_, index) => shiftDate(gridStart, index));
  const isAdmin = state.user?.role === "admin";
  const allowed = canBookUser(state.user);
  return `${pageHead("Lịch sử dụng", "Kiểm tra các tiết đã đặt, còn trống và đang tạm khóa.", allowed ? button("Đăng ký phòng", "booking-new", { symbol: "plus", style: "primary", disabled: !canBook }) : "")}
    <div class="toolbar">
      <select data-filter="room" aria-label="Chọn phòng">${options(Object.fromEntries(rooms.map(item => [item.id, `${item.code} · ${item.name}`])), room.id)}</select>
      ${button("Ngày trước", "previous-day", { symbol: "chevron-left" })}
      <input data-filter="date" type="date" aria-label="Ngày xem lịch" value="${escape(filter.date)}">
      ${button("Ngày sau", "next-day", { symbol: "chevron-right" })}
      <select data-filter="view" aria-label="Chế độ lịch">${options({ day: "Theo ngày", week: "Theo tuần", month: "Theo tháng" }, filter.view)}</select>
      ${button("Hôm nay", "today")}
      ${isAdmin && filter.date >= dateKey() ? button("Khóa tiết", "block-new", { symbol: "lock-keyhole" }) : ""}
    </div>
    ${filter.view === "month" ? `<div class="toolbar">${button("Tháng trước", "previous-month", { symbol: "chevron-left" })}<strong>${filter.date.slice(0, 7)}</strong>${button("Tháng sau", "next-month", { symbol: "chevron-right" })}</div>` : ""}
    ${filter.view !== "day" ? `<div class="week-strip" aria-label="${filter.view === "month" ? "Lịch trong tháng" : "Các ngày trong tuần"}">${days.map((date, index) => {
      const dayKey = slotKey(room.id, date);
      const count = new Set([...Object.keys(state.slots[dayKey] || {}), ...Object.keys(state.blocks[dayKey] || {})]).size;
      return `<button type="button" class="week-day${filter.view === "month" && date.slice(0, 7) !== filter.date.slice(0, 7) ? " outside-month" : ""}" aria-pressed="${date === filter.date}" data-action="choose-day" data-id="${date}">
        <span>${index % 7 === 6 ? "CN" : `Thứ ${index % 7 + 2}`}</span><strong>${displayDate(date)}</strong><small>${count} tiết bận</small></button>`;
    }).join("")}</div>` : ""}
    <section class="panel">
      ${panelHead(escape(room.name), displayDate(filter.date, true))}
      <div class="dialog-body">
        ${room.status !== "active" ? `<p class="notice">Phòng hiện ở trạng thái ${escape(roomStatuses[room.status]).toLocaleLowerCase("vi")}.</p>` : ""}
        <div class="calendar">${periods.map((time, index) => {
          const period = index + 1;
          const booked = Boolean(day[period]);
          const block = blocks[period];
          const label = block ? `Tạm khóa · ${block.reason}` : booked ? "Đã đặt" : room.status === "active" ? "Còn trống" : "Không nhận đăng ký";
          return `<button type="button" class="slot${block ? " blocked" : booked ? " booked" : ""}" data-action="book-slot" data-id="${period}" ${booked || block || !canBook || !allowed ? "disabled" : ""}>
            Tiết ${period} · ${time}<small>${escape(label)}</small></button>`;
        }).join("")}</div>
        ${isAdmin && blockRows.length && filter.date >= dateKey() ? `<div class="lock-list">${blockRows.map(([period, block]) => `<div><span>Tiết ${period} · ${escape(block.reason)}</span>${button("Mở khóa", "block-release", { id: period, style: "compact", symbol: "lock-open" })}</div>`).join("")}</div>` : ""}
      </div>
    </section>`;
}

function bookingList(state, filter, review = false) {
  const { user } = state;
  const list = [...state.bookings].filter(item => !filter.status || item.status === filter.status).sort((a, b) => b.createdAt - a.createdAt);
  const tone = { pending: "amber", approved: "green", rejected: "red", cancelled: "sky" };
  if (review && user?.role !== "admin") return empty("Trang xét duyệt dành cho quản trị viên.");
  return `${pageHead(review ? "Xét duyệt đăng ký" : "Đăng ký sử dụng", review ? "Kiểm tra yêu cầu và quyết định giữ lịch." : "Xem lịch sử và trạng thái yêu cầu đăng ký phòng.", !review && canBookUser(user) ? button("Đăng ký phòng", "booking-new", { symbol: "plus", style: "primary" }) : "")}
    ${!user ? `<p class="notice">Đăng nhập để gửi và theo dõi đơn đăng ký của bạn.</p>` : `
    <div class="toolbar"><select aria-label="Lọc trạng thái" data-filter="status">${options({ "": "Mọi trạng thái", ...bookingStatuses }, filter.status)}</select></div>
    <section class="panel">
      ${panelHead("Danh sách đăng ký", `${list.length} đơn hiển thị`)}
      ${list.length ? `<div class="table-wrap"><table><thead><tr><th>Phòng và mục đích</th><th>Ngày và tiết</th><th>Người đăng ký</th><th>Trạng thái</th><th>Thao tác</th></tr></thead><tbody>
      ${list.map(item => {
        const room = state.rooms.find(record => record.id === item.roomId);
        const canReview = user.role === "admin" && item.status === "pending";
        const canCancel = (item.status === "pending" && (user.uid === item.ownerId || user.role === "admin")) || (item.status === "approved" && user.role === "admin");
        return `<tr><td><strong>${escape(room?.code || "—")}</strong><small>${escape(item.purpose)}</small></td>
        <td><strong>${displayDate(item.date)}</strong><small>${periodLabel(item)}</small></td><td>${escape(item.ownerName)}</td><td>${pill(bookingStatuses[item.status], tone[item.status])}</td>
        <td>${button("Chi tiết", "booking-detail", { id: item.id, style: "compact" })} ${canReview ? `${button("Duyệt", "approve", { id: item.id, style: "compact primary" })} ${button("Từ chối", "reject", { id: item.id, style: "compact" })}` : ""}
        ${canCancel ? button("Hủy", "cancel", { id: item.id, style: "compact danger" }) : ""}</td></tr>`;
      }).join("")}</tbody></table></div>` : empty("Chưa có đơn đăng ký phù hợp.")}
    </section>`}`;
}

function incidents(state, filter) {
  const admin = canOperate(state.user);
  const rows = [...state.incidents].filter(item => !filter.status || item.status === filter.status).sort((a, b) => (b.updatedAt || b.createdAt) - (a.updatedAt || a.createdAt));
  const rooms = Object.fromEntries(state.rooms.map(room => [room.id, room.code]));
  const tone = { open: "amber", repairing: "blue", resolved: "green" };
  return `${pageHead("Sự cố và bảo trì", admin ? "Tiếp nhận, phân công và theo dõi tiến độ sửa chữa." : "Báo sự cố phòng học hoặc thiết bị và theo dõi tiến độ.", button("Báo sự cố", "incident-new", { symbol: "plus", style: "primary" }))}
    <div class="toolbar"><select aria-label="Lọc theo tiến độ sự cố" data-filter="status">${options({ "": "Tất cả tiến độ", ...incidentStatuses }, filter.status)}</select></div>
    ${rows.length ? `<div class="incident-list">${rows.map(item => `
      <article class="panel incident">
        <div class="incident-header"><span class="item-icon ${tone[item.status]}">${icon("wrench")}</span>
        <div><h2>${escape(item.equipmentName)}</h2><p class="text-muted">${escape(item.equipmentCode)} · Phòng ${escape(rooms[item.roomId] || "—")} · ${displayDate(dateKey(new Date(item.createdAt)))}</p></div>
        ${pill(incidentStatuses[item.status], tone[item.status])}</div>
        <p class="incident-description">${escape(item.description)}</p>
        <p class="text-muted">Người báo · ${escape(item.ownerName)}</p>
        ${item.assigneeName ? `<p class="text-muted">Phụ trách · ${escape(item.assigneeName)}${item.maintenanceDate ? ` · Bảo trì ${displayDate(item.maintenanceDate)}` : ""}</p>` : ""}
        ${item.note ? `<p class="incident-note"><strong>Phản hồi xử lý</strong><br>${escape(item.note)}</p>` : ""}
        ${item.history?.length ? `<details class="section-gap"><summary>Lịch sử xử lý</summary>
          <ul class="booking-history">${item.history.map(entry => `<li>
            <strong>${escape(incidentStatuses[entry.status])} · ${escape(entry.assigneeName)}</strong>
            <small>${displayDate(dateKey(new Date(entry.updatedAt)), true)}${entry.maintenanceDate ? ` · Lịch bảo trì ${displayDate(entry.maintenanceDate)}` : ""}</small>
            ${entry.note ? `<p>${escape(entry.note)}</p>` : ""}</li>`).join("")}</ul></details>` : ""}
        ${admin && item.status !== "resolved" ? `<div class="catalog-actions">
          ${item.status === "open" ? button("Tiếp nhận", "incident-start", { id: item.id, style: "compact" }) : ""}
          ${item.status === "repairing" ? button("Cập nhật lịch xử lý", "incident-start", { id: item.id, style: "compact" }) : ""}
          ${button("Ghi kết quả", "incident-resolve", { id: item.id, style: "compact primary" })}
        </div>` : ""}
      </article>`).join("")}</div>` : `<div class="panel">${empty("Chưa có sự cố phù hợp.")}</div>`}`;
}

function report(state, filter) {
  if (state.user?.role !== "admin") return `${pageHead("Báo cáo", "Báo cáo sử dụng dành cho quản trị viên.")}`;
  const list = reportRows(state.bookings, state.rooms, filter.from, filter.to, filter.status);
  const approved = list.filter(item => item.status === "approved");
  const counts = new Map();
  for (const item of approved) counts.set(item.code, (counts.get(item.code) || 0) + item.end - item.start + 1);
  const ranking = [...counts].sort((a, b) => b[1] - a[1]);
  const max = ranking[0]?.[1] || 1;
  const damaged = state.equipment.filter(item => ["broken", "maintenance"].includes(item.status)).reduce((sum, item) => sum + equipmentQuantity(item), 0);
  return `${pageHead("Báo cáo", "Tổng hợp phòng, thiết bị và tần suất sử dụng.", `<div class="catalog-actions">
    ${button("Xuất CSV", "report-export", { disabled: !list.length })}
    ${button("Xuất Excel", "report-excel", { symbol: "download", style: "primary", disabled: !filter.from || !filter.to || filter.from > filter.to })}</div>`)}
    <div class="toolbar report-filters">
      <label>Từ ngày <input type="date" data-filter="from" value="${escape(filter.from)}"></label>
      <label>Đến ngày <input type="date" data-filter="to" value="${escape(filter.to)}"></label>
      <select data-filter="status" aria-label="Trạng thái báo cáo">${options({ "": "Mọi trạng thái", ...bookingStatuses }, filter.status)}</select>
    </div>
    ${filter.from > filter.to ? '<p class="notice error">Ngày kết thúc phải bằng hoặc sau ngày bắt đầu.</p>' : ""}
    <div class="stat-grid report-stats">
      ${stat("Đăng ký", list.length, "Trong khoảng đã chọn", "clipboard-list", "sky", "dang-ky")}
      ${stat("Đã duyệt", approved.length, "Đơn đang giữ lịch", "calendar-check", "green", "dang-ky")}
      ${stat("Tiết đã duyệt", [...counts.values()].reduce((total, value) => total + value, 0), `Trên ${counts.size} phòng`, "clock-3", "blue", "lich-su-dung")}
      ${stat("Thiết bị cần xử lý", damaged, `${state.equipment.reduce((sum, item) => sum + equipmentQuantity(item), 0)} thiết bị trong danh mục`, "wrench", "amber", "thiet-bi")}
    </div>
    <div class="dashboard-grid">
      <section class="panel">${panelHead("Đăng ký trong kỳ", `${list.length} đơn phù hợp`)}
      ${list.length ? `<div class="table-wrap"><table><thead><tr><th>Ngày</th><th>Phòng</th><th>Tiết</th><th>Mục đích</th><th>Trạng thái</th></tr></thead><tbody>
      ${list.map(item => `<tr><td>${displayDate(item.date)}</td><td><strong>${escape(item.code)}</strong></td><td>${periodLabel(item)}</td><td>${escape(item.purpose)}</td><td>${escape(bookingStatuses[item.status])}</td></tr>`).join("")}
      </tbody></table></div>` : empty("Không có đăng ký trong bộ lọc hiện tại.")}</section>
      <section class="panel">${panelHead("Sử dụng theo phòng", "Số tiết của các đơn đang ở trạng thái đã duyệt")}
      ${ranking.length ? `<ul class="usage-bars">${ranking.map(([code, total]) => `<li><span>${escape(code)}</span><meter min="0" max="${max}" value="${total}" aria-label="${escape(code)}"></meter><strong>${total}</strong></li>`).join("")}</ul>` : empty("Chưa có tiết đã duyệt.")}</section>
    </div>
    <section class="panel section-gap">${panelHead("Phòng và thiết bị", "Số liệu danh mục hiện tại")}
      <div class="table-wrap"><table><thead><tr><th>Chỉ số</th><th>Số lượng</th></tr></thead>
      <tbody>${reportSummary(state, list).slice(0, 7).map(([label, count]) => `<tr><td>${label}</td><td>${count}</td></tr>`).join("")}</tbody></table></div>
    </section>`;
}

function roomDetail(state, filter) {
  const room = state.rooms.find(item => item.id === filter.room);
  if (!room) return empty("Không tìm thấy phòng. Hãy mở trang Phòng học để chọn lại.");
  const items = state.equipment.filter(item => item.roomId === room.id);
  const status = roomUsage(room, state.slots);
  const outcome = { free: "Phòng trống", reserved: "Đã được đăng ký", "in-use": "Đang sử dụng" }[status] || roomStatuses[status];
  return `${pageHead(escape(room.name), `${escape(room.code)} · ${escape(room.building)} · ${escape(room.type)}`, `<a class="btn primary" href="#lich-su-dung?room=${encodeURIComponent(room.id)}">${icon("calendar-days")} Xem lịch phòng</a>`)}
    <section class="panel account-panel">
      <h2>Thông tin phòng</h2>
      <p class="text-muted">${room.floor ? `Tầng ${escape(room.floor)} · ` : ""}${room.capacity} chỗ · ${escape(outcome)}</p>
      ${room.location ? `<p class="text-muted">${escape(room.location)}</p>` : ""}
      <div class="catalog-actions">
        ${canBookUser(state.user) && room.status === "active" ? button("Đăng ký phòng này", "booking-new", { id: room.id, style: "compact primary" }) : ""}
        ${state.user ? button("Báo sự cố phòng", "room-incident", { id: room.id, style: "compact" }) : ""}
      </div>
    </section>
    <section class="panel section-gap">${panelHead("Thiết bị trong phòng", `${items.length} mục thiết bị`)}
      ${items.length ? `<div class="table-wrap"><table><thead><tr><th>Mã</th><th>Thiết bị</th><th>Số lượng</th><th>Có thể mượn</th><th>Trạng thái</th></tr></thead>
      <tbody>${items.map(item => `<tr><td>${escape(item.code)}</td><td>${escape(item.name)}</td><td>${equipmentQuantity(item)}</td><td>${availableEquipment(item)}</td><td>${escape(equipmentStatuses[item.status])}</td></tr>`).join("")}</tbody></table></div>` : empty("Phòng chưa có thiết bị.")}</section>`;
}

function loans(state, filter) {
  const staff = canOperate(state.user);
  const equipment = state.equipment.find(item => item.id === filter.equipment);
  const alerts = loanAlerts(state.loans).filter(({ loan }) => !filter.equipment || loan.equipmentId === filter.equipment);
  const rows = [...state.loans].filter(item => (!filter.equipment || item.equipmentId === filter.equipment)
    && (!filter.status || (filter.status === "overdue" ? item.status === "borrowed" && item.dueDate < dateKey() : item.status === filter.status))
    && matches(filter.search, item.equipmentCode, item.equipmentName, item.ownerName)).sort((a, b) => b.createdAt - a.createdAt);
  return `${pageHead("Mượn và trả thiết bị", equipment ? `Lịch sử của ${escape(equipment.code)} · ${escape(equipment.name)}` : "Gửi yêu cầu, bàn giao, nhận lại và theo dõi hạn trả.",
    canBorrow(state.user) ? button("Tạo phiếu mượn", "loan-new", { id: equipment?.id, style: "primary", symbol: "plus" }) : "")}
    <section class="panel section-gap">
      ${panelHead("Cảnh báo hạn trả", "Nhắc hạn trả và nhận diện nguy cơ trả muộn từ lịch sử mượn.")}
      ${alerts.length ? `<ul class="activity">${alerts.map(({ loan, level, label, reason }) => `<li>
        <span class="item-icon ${level === "overdue" ? "red" : "amber"}">${icon("clock-3")}</span>
        <div class="item-copy"><strong>${escape(label)} · ${escape(loan.equipmentName)}</strong>
          <small>Hạn trả ${displayDate(loan.dueDate)}${staff ? ` · ${escape(loan.ownerName)}` : ""}${reason ? ` · ${escape(reason)}` : ""}</small></div>
        ${button("Chi tiết", "loan-detail", { id: loan.id, style: "compact" })}
      </li>`).join("")}</ul>` : empty("Chưa có phiếu sắp đến hạn hoặc quá hạn cần nhắc.")}
    </section>
    <div class="toolbar"><input type="search" data-filter="search" value="${escape(filter.search)}" placeholder="Tìm mã thiết bị hoặc người mượn" aria-label="Tìm phiếu mượn">
    <select data-filter="status" aria-label="Lọc trạng thái phiếu">${options({ "": "Mọi trạng thái", ...loanStatuses, overdue: "Quá hạn trả" }, filter.status)}</select>
    ${filter.equipment ? '<a class="btn" href="#muon-tra">Xem mọi thiết bị</a>' : ""}</div>
    <section class="panel">${panelHead("Danh sách phiếu", `${rows.length} phiếu`)}
    ${rows.length ? `<div class="table-wrap"><table><thead><tr><th>Thiết bị</th><th>Người mượn</th><th>Số lượng</th><th>Hạn trả</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
    <tbody>${rows.map(item => {
      const overdue = item.status === "borrowed" && item.dueDate < dateKey();
      const actions = item.status === "pending" && staff ? [["approved", "Duyệt"], ["rejected", "Từ chối"]] : item.status === "approved" && staff ? [["borrowed", "Bàn giao"]] : item.status === "borrowed" && staff ? [["returned", "Nhận trả"]] : [];
      if ((item.status === "pending" && (staff || item.ownerId === state.user?.uid)) || (item.status === "approved" && staff)) actions.push(["cancelled", "Hủy"]);
      return `<tr><td><strong>${escape(item.equipmentCode)}</strong><small>${escape(item.equipmentName)}</small></td><td>${escape(item.ownerName)}</td><td>${item.quantity}</td>
        <td>${displayDate(item.dueDate)}</td><td>${pill(overdue ? "Quá hạn trả" : loanStatuses[item.status], overdue || item.status === "rejected" ? "red" : item.status === "returned" ? "green" : "sky")}</td>
        <td>${button("Chi tiết", "loan-detail", { id: item.id, style: "compact" })} ${actions.map(([next, label]) => button(label, "loan-" + next, { id: item.id, style: "compact" })).join(" ")}</td></tr>`;
    }).join("")}</tbody></table></div>` : empty("Chưa có phiếu mượn phù hợp.")}</section>`;
}

function notificationPage(state) {
  const entries = notificationsFor(state);
  return `${pageHead("Thông báo", "Kết quả xét duyệt, hạn trả thiết bị và lịch bảo trì.")}
    <section class="panel">${entries.length ? `<ul class="activity">${entries.map(entry => `<li><span class="item-icon sky">${icon("bell")}</span><a href="#${entry.href}" class="item-copy"><strong>${escape(entry.label)}</strong><small>${escape(entry.text)}${entry.status ? ` · ${escape(bookingStatuses[entry.status])}` : ""}</small></a></li>`).join("")}</ul>` : empty("Chưa có thông báo.")}</section>`;
}

function accountDirectory(state, filter, mode) {
  if (state.user?.role !== "admin") return empty("Trang này dành cho quản trị viên.");
  const listed = new Map(state.profiles.map(profile => [profile.id, profile]));
  if (!listed.has(state.user.uid)) listed.set(state.user.uid, { id: state.user.uid, name: state.user.name, email: state.user.email });
  const rows = [...listed.values()].filter(profile => matches(filter.search, profile.name, profile.email, profile.department));
  return `${pageHead("Quản lý tài khoản", "Cấp tài khoản, chỉnh hồ sơ và quản lý quyền truy cập.", mode === "firebase" ? button("Thêm tài khoản", "account-new", { style: "primary", symbol: "user-plus" }) : "")}
    <div class="toolbar"><input type="search" data-filter="search" value="${escape(filter.search)}" placeholder="Tìm tên hoặc email" aria-label="Tìm tài khoản"></div>
    <section class="panel">${panelHead("Tài khoản", `${rows.length} hồ sơ`)}
    ${rows.length ? `<div class="table-wrap"><table><thead><tr><th>Họ tên</th><th>Email</th><th>Đơn vị</th><th>Vai trò</th><th>Đăng ký phòng</th><th>Thao tác</th></tr></thead>
    <tbody>${rows.map(profile => {
      const access = state.roles.find(item => item.id === profile.id);
      const role = access?.disabled ? "disabled" : access?.admin ? "admin" : access?.role || (access?.member ? "lecturer" : profile.id === state.user.uid ? "admin" : "unassigned");
      return `<tr><td><strong>${escape(profile.name)}</strong></td><td>${escape(profile.email)}</td><td>${escape(profile.department || "—")}</td><td>${escape(roles[role] || "Chưa cấp quyền")}</td>
      <td>${role === "admin" || role === "lecturer" || (role === "student" && access?.bookingAllowed) ? "Được phép" : "—"}</td>
      <td>${profile.id !== state.user.uid && mode === "firebase" ? `${button("Phân quyền", "role-edit", { id: profile.id, style: "compact" })} ${button("Sửa hồ sơ", "profile-edit", { id: profile.id, style: "compact" })}` : "—"}</td></tr>`;
    }).join("")}</tbody></table></div>` : empty("Chưa có tài khoản phù hợp.")}</section>`;
}

function account(state, mode) {
  const profile = state.profiles.find(item => item.id === state.user?.uid);
  return `${pageHead("Thông tin cá nhân", "Quản lý hồ sơ và bảo mật tài khoản.")}
    <section class="panel account-panel"><h2>${state.user ? escape(state.user.name) : "Bạn chưa đăng nhập"}</h2>
      ${state.user ? `<p class="text-muted">${escape(state.user.email)} · ${escape(roles[state.user.role] || "Người đăng ký")}</p>` : ""}
      ${profile?.department ? `<p class="text-muted">${escape(profile.department)}</p>` : ""}
      ${profile?.contact ? `<p class="text-muted">${escape(profile.contact)}</p>` : ""}
      ${state.user?.role === "unassigned" ? '<p class="notice">Hoàn thiện hồ sơ để quản trị viên có thể xét cấp quyền.</p>' : ""}
      ${mode === "demo" ? `<p class="text-muted">Dữ liệu demo được lưu trên trình duyệt này. Bạn có thể đổi vai trò để thử luồng đăng ký và duyệt đơn.</p>` : ""}
      <div class="hero-buttons">
        ${mode === "demo" ? `${button("Vai trò quản trị", "demo-role", { id: "admin", style: "primary", disabled: state.user?.role === "admin" })}
        ${button("Vai trò người đăng ký", "demo-role", { id: "member", disabled: state.user?.uid === "demo-member" })}
        ${button("Vai trò sinh viên", "demo-role", { id: "student", disabled: state.user?.uid === "demo-student" })}
        ${button("Vai trò cơ sở vật chất", "demo-role", { id: "facilities", disabled: state.user?.uid === "demo-facilities" })}` : ""}
        ${state.user && state.user.role !== "disabled" ? button("Sửa hồ sơ", "profile-edit", { style: "primary", symbol: "pencil" }) : ""}
        ${state.user && mode === "firebase" ? button("Đổi mật khẩu", "password-change", { symbol: "lock-keyhole" }) : ""}
        ${state.user ? button("Đăng xuất", "sign-out", { symbol: "log-out" }) : mode === "firebase" ? button("Đăng nhập", "sign-in", { symbol: "log-in", style: "primary" }) : ""}
      </div>
    </section>`;
}

export function renderPage(page, state, filter, mode) {
  if (state.loading) return `${pageHead(titles[page], "Đang tải dữ liệu…")}<div class="panel" aria-busy="true">${empty("Đang tải, vui lòng chờ.")}</div>`;
  if (state.error) return `${pageHead(titles[page], "Không thể tải dữ liệu.")}<p class="notice error">${escape(state.error.message)}</p><div class="toolbar">${button("Thử lại", "reload")}${state.user ? button("Đăng xuất", "sign-out") : ""}</div>`;
  if (mode === "firebase" && page !== "tai-khoan" && !hasAccess(state.user)) {
    return `${pageHead("Quản lý phòng học và thiết bị", "Đăng nhập bằng tài khoản đã được đơn vị quản lý cấp quyền.")}
      <section class="panel account-panel"><h2>${state.user ? "Tài khoản chưa được cấp quyền" : "Đăng nhập để tiếp tục"}</h2>
      <div class="hero-buttons">${state.user ? '<a class="btn primary" href="#tai-khoan">Mở thông tin cá nhân</a>' : button("Đăng nhập", "sign-in", { style: "primary", symbol: "log-in" })}</div></section>`;
  }
  switch (page) {
    case "phong-hoc": return catalog(state, filter, true);
    case "thiet-bi": return catalog(state, filter, false);
    case "lich-su-dung": return calendar(state, filter);
    case "dang-ky": return bookingList(state, filter);
    case "xet-duyet": return bookingList(state, filter, true);
    case "chi-tiet-phong": return roomDetail(state, filter);
    case "muon-tra": return loans(state, filter);
    case "su-co": return incidents(state, filter);
    case "bao-cao": return report(state, filter);
    case "thong-bao": return notificationPage(state);
    case "quan-ly-tai-khoan": return accountDirectory(state, filter, mode);
    case "tai-khoan": return account(state, mode);
    default: return dashboard(state);
  }
}
