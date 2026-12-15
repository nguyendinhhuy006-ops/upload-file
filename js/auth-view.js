import { button, escape, icon } from "./views.js";

function passwordField(id, label, autocomplete) {
  return `<label for="${id}">${label}</label>
    <div class="auth-field auth-password-field">
      ${icon("lock-keyhole")}
      <input id="${id}" name="${id === "auth-confirm-password" ? "confirmation" : "password"}" type="password"
        autocomplete="${autocomplete}" required ${autocomplete === "new-password" ? 'minlength="6"' : ""} placeholder="${label}">
      <button type="button" class="auth-password-toggle" data-action="toggle-password" aria-label="Hiện ${label.toLowerCase()}" aria-controls="${id}">${icon("eye")}</button>
    </div>`;
}

function passwordAction(step) {
  if (step === "checking") {
    return '<h1>Đặt mật khẩu mới</h1><p class="auth-description" role="status">Đang kiểm tra liên kết…</p>';
  }
  if (step === "verified") {
    return `<h1>Đặt mật khẩu mới</h1><p class="auth-description">Mật khẩu cần ít nhất 6 ký tự.</p>
      <form class="auth-form" data-form="confirm-password">
        ${passwordField("auth-password", "Mật khẩu mới", "new-password")}
        ${passwordField("auth-confirm-password", "Nhập lại mật khẩu", "new-password")}
        <p class="error auth-error" data-form-error role="alert" hidden></p>
        <button type="submit" class="btn primary auth-submit">Lưu mật khẩu ${icon("arrow-right")}</button>
      </form>`;
  }
  if (step === "changed") {
    return `<h1>Đã đặt mật khẩu mới</h1><p class="auth-description" role="status">Bạn có thể đăng nhập bằng mật khẩu vừa đặt.</p>
      <a class="btn primary auth-submit" href="/dang-nhap">Đến trang đăng nhập ${icon("arrow-right")}</a>`;
  }
  if (step === "retry") {
    return `<h1>Chưa kiểm tra được liên kết</h1><p class="auth-description" role="alert">Kiểm tra kết nối mạng rồi thử lại.</p>
      ${button("Thử kiểm tra lại", "verify-reset-link", { style: "primary" })}`;
  }
  if (step === "paste") {
    return `<h1>Mở liên kết đặt mật khẩu</h1>
      <p class="auth-description">Trong email Firebase, nhấn giữ liên kết đặt mật khẩu, sao chép địa chỉ rồi dán vào ô dưới đây.</p>
      <form class="auth-form" data-form="paste-password-link">
        <label for="auth-reset-link">Địa chỉ liên kết trong email</label>
        <textarea id="auth-reset-link" name="link" required spellcheck="false" autocomplete="off" placeholder="Dán địa chỉ liên kết"></textarea>
        <p class="error auth-error" data-form-error role="alert" hidden></p>
        <button type="submit" class="btn primary auth-submit">Tiếp tục ${icon("arrow-right")}</button>
      </form>
      <a class="auth-link" href="/dang-nhap?dat-lai=1">Yêu cầu liên kết mới</a>`;
  }
  return `<h1>Liên kết không dùng được</h1>
    <p class="auth-description" role="alert">Mã có thể bị thiếu, đã hết hạn hoặc đã được sử dụng. Bạn có thể dán địa chỉ đầy đủ từ email mới nhất hoặc yêu cầu một liên kết khác.</p>
    ${button("Dán liên kết từ email", "paste-reset-link", { style: "primary" })}
    <a class="auth-link" href="/dang-nhap?dat-lai=1">Yêu cầu liên kết mới</a>`;
}

export function renderAuthPage({ state, mode, step, email, returnPath, resetStep }) {
  let content;
  if (resetStep) {
    content = passwordAction(resetStep);
  } else if (state.loading) {
    content = '<h1>Đăng nhập</h1><p class="auth-description" role="status">Đang kiểm tra phiên đăng nhập…</p>';
  } else if (state.error) {
    content = `<h1>Đăng nhập</h1><p class="auth-description error" role="alert">${escape(state.error.message)}</p>
      ${button("Kết nối lại", "reload", { style: "primary" })}`;
  } else if (state.user) {
    content = `<h1>${state.user.role === "unassigned" ? "Tài khoản chưa được cấp quyền" : "Bạn đã đăng nhập"}</h1>
      <p class="auth-description">${escape(state.user.email)}</p>
      ${state.user.role === "unassigned" ? '<p class="notice">Liên hệ người phụ trách cơ sở vật chất để được cấp quyền.</p>' : `<a class="btn primary auth-submit" href="${escape(returnPath)}">Vào không gian làm việc ${icon("arrow-right")}</a>`}
      <div class="auth-alternative">${button("Đăng xuất", "sign-out", { symbol: "log-out" })}</div>`;
  } else if (mode === "demo") {
    content = `<h1>Đăng nhập demo</h1><p class="auth-description">Chọn vai trò để dùng thử dữ liệu mẫu.</p>
      <div class="auth-alternative">${button("Quản trị viên", "demo-role", { id: "admin", style: "primary" })}
      ${button("Người đăng ký", "demo-role", { id: "member" })}</div>`;
  } else if (step === "sent") {
    content = `<h1>Kiểm tra hộp thư</h1>
      <p class="auth-description">Nếu email đã được đăng ký, bạn sẽ nhận liên kết đặt mật khẩu. Hãy kiểm tra cả thư rác.</p>
      <div class="auth-alternative"><a class="btn" href="/dat-lai-mat-khau?dan-link=1">Liên kết trong thư báo lỗi</a></div>
      ${button("Quay lại đăng nhập", "sign-in", { style: "primary", symbol: "arrow-left" })}`;
  } else {
    const resetting = step === "reset";
    content = `<h1>${resetting ? "Đặt lại mật khẩu" : "Đăng nhập"}</h1>
      <p class="auth-description">${resetting ? "Nhập email đã được cấp quyền để nhận liên kết đặt mật khẩu." : "Sử dụng email đã được cấp quyền để vào hệ thống."}</p>
      <form class="auth-form" data-form="${resetting ? "reset-password" : "login"}">
        <label for="auth-email">Email</label>
        <div class="auth-field">
          ${icon("mail")}
          <input id="auth-email" name="email" type="email" value="${escape(email)}" autocomplete="${resetting ? "email" : "username"}" required placeholder="ten@vidu.vn">
        </div>
        ${resetting ? "" : passwordField("auth-password", "Mật khẩu", "current-password")}
        <p class="error auth-error" data-form-error role="alert" hidden></p>
        <button type="submit" class="btn primary auth-submit">${resetting ? "Gửi liên kết" : "Đăng nhập"}${icon(resetting ? "send" : "arrow-right")}</button>
      </form>
      <button type="button" class="auth-link" data-action="${resetting ? "sign-in" : "reset-password"}">${resetting ? icon("arrow-left") + " Quay lại đăng nhập" : "Thiết lập hoặc quên mật khẩu"}</button>`;
  }
  return `<div class="auth-shell">
    <section class="auth-feature" aria-label="Quản lý cơ sở vật chất">
      <a class="auth-brand" href="/" aria-label="Trang chính Quản lý phòng học">
        <span class="brand-icon">${icon("school")}</span>
        <span>Phòng học<small>Quản lý cơ sở vật chất</small></span>
      </a>
      <div class="auth-intro">
        <h2>Quản lý phòng học<br> và thiết bị</h2>
        <p>Tra cứu phòng trống, đăng ký sử dụng và theo dõi tình trạng thiết bị.</p>
      </div>
    </section>
    <section class="auth-panel">
      <div class="auth-panel-content">
        <span class="auth-form-icon">${icon("log-in")}</span>
        ${content}
      </div>
    </section>
  </div>`;
}
