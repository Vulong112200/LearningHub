# ROADMAP — Learning Hub (đa môn: Ngôn ngữ · Chứng chỉ · Tiến độ)

Cập nhật: 2026-12-07 (phiên 19). Tài liệu thiết kế cho giai đoạn mở rộng từ "N5 Learning Hub" thành **Learning Hub**.
Đọc cùng `CLAUDE.md` (quy tắc bắt buộc), `docs/PROGRESS.md` (đang ở đâu), `docs/ARCHITECTURE.md` (ADR-037).

Lộ trình học của người dùng (nguồn: `D:\Personal Development System\Personal_Development_System\03_learning_and_certifications.md`, `04_annual_roadmap.md`):
- **AWS Certified Developer – Associate**: học từ 01/2027, thi cuối 05/2027. Phiên bản hiện hành là **DVA-C03**; DVA-C02 ngừng thi 30/11/2026.
- **JLPT N4**: thi tháng 7/2027. Lịch 2027 chưa công bố; theo lệ thường là Chủ nhật đầu tháng 7.
- **Tiếng Anh 4 kỹ năng**: 20–30 phút/ngày từ đầu 2027, đánh giá theo **VSTEP bậc 3 (B1)**, tập trung vào Q2–Q3/2027.
- Tải học 8–12 giờ/tuần; tháng 3 thường OT cao.
- **Quy tắc chuyển pha**: mock ổn định + tự giải thích được + có lab/sản phẩm minh chứng.
- Về sau: SAA (Q4/2027), N3 (2028), CAPM/Google PM (2028).

## 1. Quyết định đã chốt với người dùng (07/12/2026)
| Quyết định | Lựa chọn |
|---|---|
| Kiến trúc | **1 Learning Hub, gồm lõi chung và các module**. Không tách nhiều app. Thêm ngôn ngữ/chứng chỉ mới bằng 1 profile + nội dung (+ module UI khi cần). |
| Tên | Thư mục `D:\LearningHub`, repo GitHub `LearningHub`, tiêu đề app "Learning Hub". |
| Cách làm | Build trực tiếp trong repo này, theo phase. |
| Theo dõi tiến độ | Dashboard tiến độ nhẹ ngay trong Hub. Export JSON/CSV theo entity của spec quản lý cá nhân để sau này đưa sang app quản lý mục tiêu. |
| Tiếng Anh | Bám định dạng **VSTEP.3-5** (mục tiêu B1). |
| Tiếng Nhật N4 | Bám **Minna no Nihongo bài 26–50** (51 = "N4 bổ sung"). |

## 2. Cấu trúc hệ thống
```
Learning Hub (1 server :8000, 1 DB data/database/hub.sqlite)
├─ Ngôn ngữ
│   ├─ Tiếng Nhật   track JLPT_N5 (đã có) · JLPT_N4 (phase 3) · N3… sau này
│   └─ Tiếng Anh    track VSTEP_B1 (phase 4)
├─ Chứng chỉ
│   └─ AWS DVA-C03  track AWS_DVA_C03 (phase 2) · SAA, CAPM… sau này
└─ Tiến độ          gộp mọi track (phase 1)
```
- **Track** là một kỳ thi người học chuẩn bị (ADR-037). Bảng `tracks` lưu phần người học đặt: ngày thi, giờ/tuần, đang dùng hay không. Cấu trúc bài thi nằm ở `backend/hub/learning/profiles.py`: phần thi, thời gian, số câu, thang điểm, mốc đỗ, trọng số domain, nguồn chính thức.
- Mọi đề/câu hỏi/lượt thi/thẻ SRS đều thuộc một track (`exams.track`, `exam_attempts.track`, `srs_cards.track`; câu hỏi lấy track qua `exam_id`). Thống kê, câu sai, điểm yếu và dashboard luôn lọc theo track, nên các môn không trộn lẫn.
- **Lõi chung**, không thuộc môn nào:
  - `db.py`, `repo.py` (phần thi/SRS/hoạt động/track);
  - `learning/exam.py` (chấm điểm + ước lượng theo profile), `learning/srs.py`, `learning/analytics.py`, `learning/profiles.py`;
  - `api.py` (thi, SRS, sao lưu, `/api/tracks`).
- **Module môn học**:
  - Tiếng Nhật: code hiện có giữ nguyên vị trí (`ingestion/`, `validation/`, `learning/question_gen.py`) để không phá import, script và test.
  - Module mới đặt ở `backend/hub/modules/<môn>/` (router riêng, gắn vào `create_app`) và `frontend/src/modules/<môn>/`.
  - Khi chạm tới code Nhật, có thể chuyển dần về `modules/japanese/`. Mỗi lần chuyển phải có test xanh, không làm hàng loạt.
- **Frontend**:
  - Thanh trên chia nhóm Ngôn ngữ / Chứng chỉ / Tiến độ; module chỉ hiện khi đã có màn hình chạy được.
  - Tiếng Nhật giữ route cũ không tiền tố (`#/exam`, `#/grammar`…) để link đã lưu và kế hoạch vẫn đúng.
  - Module khác dùng tiền tố: `#/cert/...`, `#/en/...`, `#/progress`.

## 3. Các phase
Mỗi phase là một nhóm chức năng hoàn chỉnh. Xong phase thì có test, cập nhật `PROGRESS.md` + ADR, rồi commit.

### Phase 0 — Nền tảng đa môn ✅ (phiên 19, ADR-037)
- Track + exam profile.
- Migration giữ nguyên dữ liệu N5: kiểm bằng test trên bản sao DB thật, chấm lại mọi lượt đã nộp ra cùng kết quả.
- Lọc theo track ở mọi truy vấn thi/thống kê.
- Câu **multiple response** ("Choose TWO"): chấm đúng khi chọn đủ và đúng tất cả.
- Đề một khối giờ (AWS: 130 phút cho 65 câu, chia tỉ lệ khi ít câu hơn).
- Ước lượng 3 loại: `jlpt`, `scaled` (100–1000), `band10` (VSTEP).
- Nhãn nguồn câu hỏi lấy từ `source_type`/`is_official` thật.
- Thanh module; đổi tên thành Learning Hub.

### Phase 1 — Module Tiến độ
- Bảng `study_sessions(id, track, date, minutes, kind, note, source)`:
  - `kind`: `app | video | lab | docs | reading | other`;
  - `source`: `auto` (suy từ hoạt động trong app theo track, `analytics.active_seconds`) hoặc `manual` (Udemy, lab AWS, đọc docs ngoài app).
- Bảng `weekly_reviews` theo mẫu Weekly Review (`07_tracking_templates.md`): kết quả, việc chưa xong + nguyên nhân, trở ngại, 3 ưu tiên, mức tải (nhẹ / bình thường / OT).
- Bảng `lab_evidence(track, title, task_ref, url, done_at)`: minh chứng cho quy tắc chuyển pha.
- Trang `#/progress`:
  - giờ kế hoạch vs thực tế theo tuần × track (`tracks.weekly_target_hours`);
  - đếm ngược ngày thi (`tracks.exam_date`);
  - xu hướng điểm mock + ước lượng theo track;
  - checklist chuyển pha.
  - **Dữ liệu chưa nhập hiển thị "chưa nhập", không tính là 0.**
- Export JSON/CSV với tên entity `StudySession`, `ExamAttempt`, `Certification`, `Review`.
- Biểu đồ: đọc skill `dataviz` trước khi vẽ.

### Phase 2 — Module Chứng chỉ: AWS DVA-C03 (ưu tiên vì thi sớm nhất)
- Khung đề (exam guide C03, đọc ngày 07/12/2026):
  - 65 câu (50 tính điểm + 15 không tính), 130 phút, thang 100–1000, đỗ 720, chấm bù trừ (chỉ cần tổng đạt).
  - Dạng câu: multiple choice (1/4) và multiple response (≥2 đáp án trong ≥5 lựa chọn, phải chọn đủ).
- Domain (key `section` trong DB):
  - `development`: D1 Development with AWS Services 30% — task 1.1 code cho ứng dụng chạy trên AWS, 1.2 code cho Lambda, 1.3 dùng data store.
  - `security`: D2 Security 26% — 2.1 xác thực/phân quyền, 2.2 mã hoá + dữ liệu nhạy cảm, 2.3 rủi ro khi tích hợp dịch vụ AI.
  - `testing_deployment`: D3 Testing and Deployment 22% — 3.1 chuẩn bị artifact, 3.2 kiểm thử tự động, 3.3 CI/CD.
  - `troubleshooting`: D4 Troubleshooting and Optimization 22% — 4.1 root cause, 4.2 logging/monitoring/observability, 4.3 tối ưu.
- Dữ liệu `data/normalized/cert/aws_dva_c03/`:
  - `exam_guide.json`: domain → task → skill, chép từ exam guide; có `source_url`, `retrieved_at`.
  - `topics/*.json`: bài học theo task. Mỗi mục kiến thức có `references[{title,url}]` trỏ docs.aws.amazon.com / whitepaper / FAQ. Thông tin hay đổi (quota, giá, giới hạn) gắn `volatile: true`.
  - `flashcards/*.json`: SRS hướng `front_back`, `track=AWS_DVA_C03`.
  - `questions/*.json`: câu tình huống.
    - 4 lựa chọn chọn 1, hoặc 5–6 lựa chọn chọn N; `extra.select_count`, `extra.task_id`.
    - Giải thích từng lựa chọn (`option_explanations`) + `references`.
    - Đề `BANK_AWS_DVA_C03_*`, `source_type=AI_GENERATED`, `is_official=0`.
- Kiểm chứng (cùng tinh thần ADR-019/020):
  - Luật tự động: số lựa chọn, số đáp án = `select_count`, `task_id` có trong exam guide, mọi giải thích có ≥1 URL docs AWS chính thức, không trùng câu.
  - 2 AI giải mù độc lập, bằng chứng ở `data/normalized/ai_review/aws_dva_c03_questions_review.json`.
  - `verified` chỉ khi key = A = B.
- **Không** chép câu hỏi từ bộ đề thương mại / Udemy / trang đề bên thứ ba. Official Practice Question Set trên AWS Skill Builder: người dùng tự làm; điểm nhập vào Tiến độ.
- UI `#/cert/...`:
  - học theo domain/task, flashcard;
  - luyện theo domain hoặc điểm yếu;
  - mock 65 câu / 130 phút theo trọng số domain;
  - ôn câu sai;
  - lab gợi ý gắn `lab_evidence` (ứng dụng mẫu: Spring Boot + API Gateway/ALB + ECS/EC2 + RDS PostgreSQL + S3 + IAM least privilege + CloudWatch + CI/CD).
- Mục tiêu ban đầu: đủ topic 4 domain, ≥300 câu verified, ≥2 mock đầy đủ; bổ sung dần.

### Phase 3 — JLPT N4 (Minna bài 26–50) — nền ✅ phiên 22 (ADR-039), đang hoàn thiện nội dung
- Theo ADR-015: file mới, không ghi đè N5.
  - Files: `grammar/grammar_n4.json`, `kanji/kanji_n4.json`, `supplements/vocabulary_n4.json`, `grammar_questions/n4/`, `reading_questions/n4/`.
  - Đề `BANK_N4_*`, `level='N4'`, `track='JLPT_N4'`.
- Gỡ chữ "N5" cứng trong `ingestion/knowledge.py`, `ingestion/pipeline.py`: truyền level/track làm tham số.
- Gỡ "26 = N5 bổ sung" khỏi `api._grammar_lessons` / `_lessons_label`: dùng `profiles.lesson_range`.
- Tập kanji cho luật kiểm tra theo cấp: N4 = N5 ∪ N4. Danh sách tham khảo = KANJIDIC2 cờ JLPT cũ cấp 3, gắn nhãn không chính thức.
- Từ vựng:
  - Nếu người dùng đặt CSV flashcard bài 26–50 vào `docs/N4/flashcards/`: nhập như N5, thư mục chỉ đọc.
  - Nếu không có: biên soạn theo bài và đối chiếu JMdict.
- Đề mẫu chính thức N4 (jlpt.jp 問題例): người dùng tải về, để ngoài git.
- UI: chọn cấp N5/N4 trong module Tiếng Nhật (lưu bằng `readPref`); dashboard/ôn SRS/thi theo cấp đã chọn.
- Profile N4: thời gian 25/55/35 phút (JEES 2026-2). **Mốc đỗ 90/180, sàn 38/19 phải đối chiếu lại jlpt.jp** (trang bảo trì ngày 07/12/2026).

### Phase 4 — Module Tiếng Anh: VSTEP B1 — bản đầu ✅ phiên 22 (ADR-040)
- Định dạng (QĐ 729/QĐ-BGDĐT 2015 + tài liệu tiêu chí chấm của ĐH Quy Nhơn):
  - Listening: 3 phần, 35 câu, ~40 phút.
  - Reading: 4 bài, 40 câu, 60 phút.
  - Writing: 60 phút. Task 1 thư/email ≥120 từ, trọng số 1/3; Task 2 luận ≥250 từ, trọng số 2/3.
  - Speaking: 12 phút, 3 phần (giao tiếp xã hội · thảo luận giải pháp · phát triển chủ đề).
  - Mỗi kỹ năng 0–10 (bước 0,5); trung bình 4,0–5,5 = B1, 6,0–8,0 = B2, 8,5–10 = C1.
- Listening/Reading: trắc nghiệm qua engine chung.
  - Bài do AI biên soạn, gắn nhãn AI_GENERATED.
  - Audio = TTS trình duyệt, gắn nhãn "TTS".
  - Kiểm chứng 2 AI giải mù.
- Writing:
  - Bảng `en_tasks`, `en_submissions`, `en_error_log`.
  - Trang soạn có đồng hồ + đếm từ.
  - Rubric VSTEP: hoàn thành nhiệm vụ, tổ chức bài, từ vựng, ngữ pháp.
  - Có thêm đề theo công việc: status report, giải thích issue/root cause.
- Speaking: ghi âm MediaRecorder vào `data/user_audio/` (gitignore); tự chấm theo rubric: ngữ pháp, từ vựng, phát âm, độ trôi chảy, phát triển chủ đề, mạch lạc.
- Từ vựng B1: thẻ SRS `front_back` từ danh sách có giấy phép mở (ví dụ CEFR-J), ghi nguồn.
- Skill `.claude/skills/cham-viet-vstep/`: Claude đọc bài nộp/transcript trong DB, chấm theo rubric, ghi feedback + lỗi lặp lại. Không cần API key; làm theo mẫu skill `on-diem-yeu`.

### Phase 5 — Nhập bài học Udemy (cuối tháng) + skill vận hành — skill ✅ phiên 22, chờ nội dung
- `data/raw/udemy/<track>/` (gitignore, bản quyền): ghi chú/transcript người dùng đưa vào.
- Skill `.claude/skills/nhap-udemy/`: ánh xạ vào task/bài, bổ sung topic/flashcard `origin="udemy+ai"`, **đối chiếu lại docs chính thức**, đi qua cùng pipeline kiểm chứng. Không chép nguyên văn câu hỏi của khoá học.
- Skill `.claude/skills/tao-cau-hoi/`: quy trình chuẩn soạn câu, chạy 2 AI giải mù, import theo track.

## 4. Quy tắc nội dung chung cho mọi môn
1. AI được soạn nội dung, nhưng **không tự tạo "sự thật"**. Mỗi mục kiến thức phải truy được nguồn:
   - AWS: docs chính thức;
   - JLPT: jlpt.jp / JEES, tài liệu tham khảo gắn nhãn;
   - VSTEP: văn bản định dạng + tiêu chí chấm.
2. Câu hỏi do AI soạn luôn là `AI_GENERATED`, `is_official=0`, có giải thích từng lựa chọn, chỉ `verified` khi qua luật + 2 AI giải mù khớp đáp án.
3. Thông tin dễ đổi (phiên bản kỳ thi, lệ phí, lịch thi, quota dịch vụ) ghi kèm ngày đọc và phải kiểm lại khi đăng ký thi.
4. Không scrape trang đề của bên thứ ba; không commit tài liệu có bản quyền (đề thật, audio, khoá học, bài làm ghi âm).
5. Ước lượng điểm luôn ghi rõ "không phải điểm chính thức".
