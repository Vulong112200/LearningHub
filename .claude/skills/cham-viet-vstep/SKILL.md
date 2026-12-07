---
name: cham-viet-vstep
description: Chấm bài Viết (Writing) và bản chép bài Nói (Speaking) VSTEP B1 của người học trong Learning Hub theo rubric VSTEP.3-5 (QĐ 729/QĐ-BGDĐT), lưu điểm + nhận xét tiếng Việt vào DB và ghi nhận lỗi lặp lại vào Error Log. Dùng khi người học nói "chấm bài viết", "chấm speaking", "sửa bài tiếng Anh", hoặc gõ /cham-viet-vstep.
---

# Chấm Viết & Nói VSTEP B1 (ADR-040)

Skill này đọc các bài nộp trong bảng `en_submissions` (qua REST `/api/en/*` hoặc SQLite `data/database/hub.sqlite`), chấm chi tiết theo tiêu chí VSTEP.3-5, lưu kết quả lại vào app để người học xem ở `#/en/writing`, `#/en/speaking`, `#/en/overview`, và cập nhật sổ lỗi `en_error_log`. Không cần API key bên ngoài.

## Thang chấm chuẩn VSTEP.3-5 (0–10, bước 0.5)
- **Mốc bậc**: 4.0–5.5 = **B1** (mục tiêu) · 6.0–8.0 = **B2** · 8.5–10.0 = **C1**.
- **Writing** (`rubric_scores` gồm 4 khoá):
  - `task_fulfillment`: trả lời đủ các ý trong đề, đúng giọng văn (thân mật / trang trọng), đủ số từ tối thiểu (Task 1 ≥ 120 từ; Task 2 ≥ 250 từ).
  - `organization`: chia đoạn hợp lý, có câu chủ đề và từ nối (linking words) mạch lạc.
  - `vocabulary`: từ vựng phù hợp chủ đề B1/B2, dùng đúng collocation, không lặp từ quá mức.
  - `grammar`: đa dạng câu đơn và câu phức, kiểm soát thì, mạo từ, giới từ, sự hoà hợp chủ-vị.
- **Speaking** (`rubric_scores` gồm 5 khoá, chấm khi bài nộp có `content_text` hoặc sau khi chạy Whisper trên `audio_path`):
  - `grammar`, `vocabulary`, `pronunciation` (nếu chỉ có chữ thì ước lượng qua từ dễ phát âm sai hoặc giữ điểm trung lập kèm ghi chú), `fluency`, `discourse`.
- `overall_score`: trung bình cộng các tiêu chí, làm tròn đến **0.5** gần nhất.

## Các bước
1. **Đảm bảo server đang chạy** (`http://127.0.0.1:8000`; nếu chưa chạy thì bật bằng `backend/.venv/Scripts/pythonw.exe backend/scripts/launch.py`).
2. **Lấy bài nộp và đề gốc**:
   ```bash
   curl -s "http://127.0.0.1:8000/api/en/submissions?limit=20"
   curl -s "http://127.0.0.1:8000/api/en/tasks"
   curl -s "http://127.0.0.1:8000/api/en/errors"
   ```
   Ưu tiên các bài có `graded_by == null` hoặc `graded_by == "self"` (trừ khi người học chỉ định `#id` cụ thể). Nếu bài Speaking có `has_audio: true` mà chưa có `content_text`, có thể dùng Whisper sẵn trong máy để chép lời từ `data/user_audio/en_sub_<id>.webm` trước khi chấm.
3. **Chấm từng bài công bằng, sát thực tế (không nâng điểm ảo)**:
   - Đối chiếu từng yêu cầu trong `prompt_en` của `task_id` và `word_count` so với `min_words`.
   - Soạn `feedback_vi` ngắn gọn, rõ ràng theo 4 mục:
     1. Điểm từng tiêu chí + lý do ngắn;
     2. Các câu/cụm sai trong bài → cách sửa tự nhiên ở mức B1+/B2;
     3. Dàn ý / câu mẫu cải tiến cho đúng đề đó;
     4. 1–2 việc cần chú ý ở bài sau.
4. **Lưu điểm và nhận xét vào app**:
   ```bash
   curl -s -X PATCH "http://127.0.0.1:8000/api/en/submissions/<ID>" \
     -H "Content-Type: application/json" \
     -d '{"rubric_scores":{"task_fulfillment":5.5,"organization":5.5,"vocabulary":5.0,"grammar":5.0},"graded_by":"claude","feedback_vi":"..."}'
   ```
5. **Ghi sổ lỗi lặp lại (`en_error_log`)**:
   - Với mỗi lỗi ngữ pháp / từ vựng / giới từ / collocation đáng nhớ trong bài (tối đa 3–4 lỗi trọng tâm/bài), gọi:
     ```bash
     curl -s -X POST "http://127.0.0.1:8000/api/en/errors" \
       -H "Content-Type: application/json" \
       -d '{"submission_id":<ID>,"skill":"writing","category":"preposition","pattern":"discuss about the issue","correction":"discuss the issue","note_vi":"discuss là ngoại động từ, không đi với about"}'
     ```
6. **Báo cáo cho người học** (tiếng Việt): bảng điểm từng bài vừa chấm, ước lượng bậc hiện tại (đạt B1 hay chưa), và 3 lỗi cần tránh nhất trước bài viết tiếp theo.

## Đừng
- Đừng tự tạo bài nộp giả trong DB thật.
- Đừng cho điểm ≥ 6.0 (B2) nếu bài thiếu hụt nghiêm trọng số từ tối thiểu hoặc bỏ sót câu hỏi con trong đề.
