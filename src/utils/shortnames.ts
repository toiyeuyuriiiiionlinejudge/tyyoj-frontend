export const conflictMessage = (vi: boolean) => vi ? 'Tên này đã được dùng hoặc dữ liệu đã thay đổi. Hãy tải lại trang.' : 'This name is in use or the record has changed. Reload the page.';

export function confirmRename(old: string | null | undefined, next: string, vi: boolean) {
  return !old || old === next.trim() || window.confirm(vi
    ? `Đổi “${old}” thành “${next.trim()}”? Liên kết cũ sẽ ngừng hoạt động và người khác có thể dùng lại tên cũ.`
    : `Change “${old}” to “${next.trim()}”? Old links will stop working and someone else may reuse the old name.`);
}
