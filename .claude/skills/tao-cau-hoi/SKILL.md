---
name: tao-cau-hoi
description: Quy trình chuẩn biên soạn câu hỏi luyện tập / thi thử mới cho mọi track trong Learning Hub (JLPT_N5, JLPT_N4, AWS_DVA_C03, VSTEP_B1): đối chiếu nguồn chuẩn, kiểm luật tự động, chạy 2 AI giải mù độc lập, xử lý câu lệch và import verified vào DB. Dùng khi người học yêu cầu tạo thêm câu hỏi hoặc gõ /tao-cau-hoi.
---

# Quy trình tạo & kiểm chứng câu hỏi đa môn (`/tao-cau-hoi`)

Mọi câu hỏi do AI biên soạn trong Learning Hub đều có `source_type="AI_GENERATED"`, `is_official=0`, và **chỉ được đặt `verification_status="verified"`** khi đồng thời:
1. Sạch toàn bộ luật kiểm tra tự động của môn đó (`errors = 0`, `warnings = 0`);
2. Có kết quả **2 AI giải mù độc lập** khớp hoàn toàn với đáp án gốc (`key == solver_a == solver_b`).

## Bảng định tuyến theo Track
| Track | Thư mục câu hỏi | Lệnh kiểm luật | File bằng chứng giải mù (`data/normalized/ai_review/`) | Lệnh import |
|---|---|---|---|---|
| `AWS_DVA_C03` | `data/normalized/cert/aws_dva_c03/questions/<d>_<t>.json` | `python -m hub cert-check` | `aws_dva_c03_questions_review.json` | `python -m hub cert-import AWS_DVA_C03` |
| `VSTEP_B1` | `data/normalized/english/vstep_b1/listening_reading.json` | `python -m hub en-check` | `vstep_b1_questions_review.json` | `python -m hub en-import` |
| `JLPT_N4` | `data/normalized/grammar_questions/n4/grammar_questions_n4.json`<br>`data/normalized/reading_questions/n4/reading_questions_n4.json` | `python -m hub n4-check` | `grammar_questions_n4_review.json`<br>`reading_questions_n4_review.json` | `python -m hub n4-import` |
| `JLPT_N5` | `data/normalized/grammar_questions/sets/weak_<YYYYMMDD>.json` | `.claude/skills/on-diem-yeu/scripts/check_questions.py` | `grammar_questions_review.json` | `python -m hub import` (chỉ chạy trên máy có đủ `data/raw/`) |

## Các bước thực hiện
1. **Xác định phạm vi & căn cứ kiến thức**:
   - **AWS DVA-C03**: đọc `exam_guide.json` + `topics/<d>_<t>.json`, tra cứu `docs.aws.amazon.com` cho từng chi tiết kỹ thuật. Hỗ trợ `select_count: 1` (4 lựa chọn A–D) và `select_count: 2` (`(Choose TWO.)`, 5 lựa chọn A–E). Giải thích từng lựa chọn song ngữ + `references`.
   - **VSTEP B1**: bám QĐ 729/QĐ-BGDĐT; Listening có `transcript` tự nhiên để đọc TTS; Reading gắn `passage_id` với đoạn văn có `translation_vi`; giải thích đủ 4 phương án A–D bằng tiếng Việt.
   - **JLPT N4 / N5**: bám mẫu ngữ pháp đã `verified` và tập Kanji đúng cấp (`N5` cho N5; `N5 ∪ N4` cho N4). Câu 文法1 có đúng 1 ô `（　　）`; câu ★ có đúng 3 ô `＿＿` + 1 ô `★` và chỉ có 1 thứ tự ghép hợp lệ.
2. **Kiểm luật tự động**:
   - Chạy lệnh kiểm luật tương ứng trong bảng trên từ thư mục `backend/` (`backend/.venv/Scripts/python -X utf8 ...`).
   - Sửa đến khi **0 lỗi, 0 cảnh báo** và không trùng nội dung câu hỏi đã có.
3. **Chuẩn bị gói đề mù (Stripped Blind Packets)**:
   - Xuất câu hỏi mới ra thư mục tạm, **chỉ giữ** `id`, đề bài, đoạn văn/transcript (nếu là câu đọc/nghe), `options`, `select_count` / `star_position`.
   - **Tuyệt đối xoá** `answer`, `expected_sequence`, `explanation`, `option_explanations`, `grammar_id`.
   - Chia thành 2 cách độc lập: **Lượt A** (theo nhóm chủ đề/task) và **Lượt B** (xáo trộn chẵn/lẻ liên nhóm).
4. **Chạy 2 AI giải mù độc lập**:
   - Khởi chạy 2 subagent độc lập, cấm đọc thư mục `data/normalized/`.
   - Đối chiếu kết quả với đáp án gốc:
     - Nếu `key == A == B`: ghi vào file `*_review.json` tương ứng.
     - Nếu lệch: kiểm tra xem câu có mơ hồ hoặc có 2 đáp án hợp lệ không. Nếu câu có lỗi, **sửa lại câu hỏi/phương án nhiễu** (ghi `review_log`), rồi tạo gói mù mới và **giải mù lại** câu đó bằng 2 solver mới cho đến khi khớp thật sự. Nếu không sửa được thì đặt `"excluded": true` (không bao giờ ép đáp án hoặc sửa tay kết quả solver).
5. **Import & Kiểm thử**:
   - Chạy lệnh import tương ứng (`cert-import`, `en-import`, `n4-import`), xác nhận `needs_review: 0`.
   - Chạy pytest cho module tương ứng, khởi động lại server nền nếu cần, và báo cáo số câu mới đã `verified`.
