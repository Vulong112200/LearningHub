---
name: nhap-udemy
description: Chuyển ghi chú hoặc transcript bài học Udemy người học tự lưu ở data/raw/udemy/<track>/ thành bài học và thẻ SRS chuẩn hoá (origin="udemy+ai") sau khi đối chiếu tài liệu chính thức (AWS docs, exam guide), rồi kiểm luật và import vào Learning Hub. Dùng khi người học đưa nội dung khoá học vào hoặc gõ /nhap-udemy.
---

# Nhập kiến thức từ ghi chú khoá học Udemy (ROADMAP Phase 5)

Ghi chú/transcript từ khoá học thương mại chỉ được dùng làm **gợi ý chủ đề và dàn ý học tập**. Mọi khẳng định kỹ thuật đưa vào Learning Hub phải đối chiếu lại với **tài liệu chính thức** (`docs.aws.amazon.com`, whitepaper, FAQ) và trích dẫn URL thật.

## Quy tắc bản quyền & dữ liệu (bắt buộc)
- Thư mục đầu vào: `data/raw/udemy/<track>/` (ví dụ `data/raw/udemy/aws_dva_c03/`). Thư mục `data/raw/` đã nằm trong `.gitignore` — **tuyệt đối không commit** transcript, slide hay tài liệu khoá học.
- **Không bao giờ chép nguyên văn câu hỏi trắc nghiệm** từ khoá học Udemy hay bộ đề thương mại vào `questions/*.json`. Nếu cần thêm câu hỏi luyện cho chủ đề vừa học, dùng skill `/tao-cau-hoi` để tự biên soạn tình huống mới từ AWS docs + chạy 2 AI giải mù.

## Các bước
1. **Đọc tài liệu thô và khung đề**:
   - Liệt kê các tệp người học đặt trong `data/raw/udemy/<track>/` (`.md`, `.txt`, `.srt`, `.vtt`, `.pdf`).
   - Đọc `data/normalized/cert/<track_lower>/exam_guide.json` và `AUTHORING_BRIEF.md` để ánh xạ từng bài ghi chú vào đúng `task_id` (ví dụ `1.2`) và `skill_ids` (ví dụ `1.2.3`).
2. **Đối chiếu tài liệu chính thức**:
   - Với mỗi khái niệm, giới hạn (quota/limit), tham số API/CLI nêu trong ghi chú, tra cứu lại trên `docs.aws.amazon.com`.
   - Nếu thông tin trong khoá học đã cũ (ví dụ giao diện cũ, giới hạn cũ hoặc tính năng từ thời DVA-C02), cập nhật theo tài liệu hiện hành của DVA-C03 và ghi chú rõ. Các con số dễ thay đổi (quota, giá) phải gắn `"volatile": true`.
3. **Cập nhật hoặc thêm Bài học (`topics/<d>_<t>.json`) & Flashcard (`flashcards/<d>_<t>.json`)**:
   - Giữ đúng schema của `modules/cert/content.py`:
     - Bài học mới: `id` nối tiếp `AWS_L_<d>_<t>_<NN>`, song ngữ `en`/`vi`, mỗi `point` có `references: [{title, url}]` trỏ tới trang `docs.aws.amazon.com` đã kiểm, `audited: true`, `review_log` ghi rõ `"origin": "udemy+ai"` và ngày đối chiếu.
     - Thẻ SRS mới: `id` nối tiếp `AWS_C_<d>_<t>_<NNN>`, mặt trước/sau song ngữ `en`/`vi`, `references` chính thức, `audited: true`.
   - Giữ nguyên line-ending của file trong repo.
4. **Kiểm luật tự động**:
   ```bash
   cd backend
   .venv/Scripts/python -X utf8 -m hub cert-check
   ```
   Phải đạt `errors: 0` (không trùng ID, không thiếu bản dịch, mọi điểm đều có URL chính thức hợp lệ).
5. **Nhập vào DB và kiểm thử**:
   ```bash
   .venv/Scripts/python -X utf8 -m hub cert-import AWS_DVA_C03
   .venv/Scripts/python -m pytest tests/test_cert.py tests/test_tracks.py -q
   ```
6. **Khởi động lại server nền** (chỉ dừng đúng tiến trình `python* -m hub serve`, không đụng tiến trình Python khác trên máy) và báo cáo số bài học / thẻ SRS mới đã thêm theo từng Task.
