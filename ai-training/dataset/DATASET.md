# Bộ dữ liệu TimViec

File này do `build_dataset.py` tạo ra, đừng sửa tay.

## Nguồn
- `sources/*.md`: 104 mục hỏi đáp, 338 cách hỏi (nhóm tự soạn).
- `sources/hoi_thoai_mau.jsonl`: hội thoại nhiều lượt tự soạn.
- `public/data/jobs.js`: 16 tin tuyển dụng demo, dùng để sinh mẫu về việc làm.

## Định dạng
Mỗi dòng: `{"messages": [{"role": "system"}, {"role": "user"}, {"role": "assistant"}]}`.
System prompt chứa luật trong `backend/rules.json`, có thể kèm danh sách việc làm.

## Số mẫu theo nhóm
| Nhóm | Train | Val |
|---|---|---|
| an_toan | 42 | 8 |
| chi_tiet_viec | 89 | 7 |
| cv | 84 | 17 |
| di_lam | 26 | 6 |
| giao_tiep | 14 | 3 |
| hoi_thoai_mau | 12 | 0 |
| khong_co_du_lieu | 13 | 5 |
| lo_trinh | 48 | 12 |
| luat_lao_dong | 57 | 14 |
| luong | 38 | 8 |
| ngoai_pham_vi | 44 | 8 |
| phong_van | 78 | 18 |
| phong_van_theo_viec | 14 | 2 |
| so_sanh_viec | 29 | 1 |
| tim_viec | 299 | 35 |
| ung_tuyen | 38 | 9 |
| **Tổng** | **925** | **153** |

## Cách sửa
Thêm mục vào file trong `sources/` rồi chạy lại `build_dataset.py` và `validate_dataset.py`.

## Hạn chế
- Dữ liệu do nhóm tự soạn và sinh theo mẫu, chưa có hội thoại thật của người dùng.
- Phần luật lao động chỉ để tham khảo, cần kiểm tra lại khi luật thay đổi.
- Val gồm các cách hỏi khác của chủ đề đã học, nên không đo được khả năng gặp chủ đề mới.
