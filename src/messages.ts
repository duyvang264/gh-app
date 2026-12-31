import i18next from "i18next";

const vi = {
  failure: "Không thể tải dữ liệu",
  denied: "Không có quyền truy cập",
  missing: "Không tìm thấy bệnh nhân",
  login: "Vui lòng đăng nhập",
  conflict: "Phiên bản đã thay đổi",
  invalid: "Dữ liệu chưa hợp lệ. Kiểm tra lại trường này.",
  "GH-PAT-020": "Nhập họ hoặc tên bệnh nhân.",
  "GH-PAT-021": "Kiểm tra họ hoặc tên.",
  "GH-PAT-022": "Nhập hệ thống cấp định danh.",
  "GH-PAT-023": "Nhập giá trị định danh.",
  "GH-PAT-025": "Ngày sinh không được ở tương lai.",
  "GH-PAT-026": "Dùng YYYY, YYYY-MM hoặc YYYY-MM-DD.",
  "GH-PAT-027": "Kiểm tra ngày mất và ngày sinh.",
  "GH-PAT-028": "Kiểm tra địa chỉ email.",
  "GH-PAT-029": "Số điện thoại cần ít nhất một chữ số.",
  "GH-PAT-030": "Địa chỉ URL chưa hợp lệ.",
  "GH-PAT-032": "Nhập mã ngôn ngữ BCP-47.",
  "GH-PAT-033": "Nội dung quá dài.",
  "GH-PAT-054": "Không hỗ trợ trường tham chiếu này.",
  "GH-PAT-055": "Không thể sửa định danh được bảo vệ.",
  "per-1": "Kiểm tra thứ tự ngày bắt đầu và kết thúc.",
  "pat-1": "Nhập tên, địa chỉ hoặc kênh liên hệ.",
  "cpt-2": "Chọn kênh liên hệ.",
};
void i18next.init({
  lng: "vi",
  resources: { vi: { translation: vi } },
  initAsync: false,
});
export const message = (code: string) =>
  i18next.t(Object.hasOwn(vi, code) ? code : "invalid");
