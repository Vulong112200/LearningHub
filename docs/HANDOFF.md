# HANDOFF — tiếp tục phát triển Learning Hub

Cập nhật: 2026-12-08, phiên 23. Dành cho phiên tiếp theo mở project `D:\LearningHub` (và người dùng).

Thứ tự đọc:
1. File này.
2. `CLAUDE.md`: quy tắc bắt buộc.
3. `docs/PROGRESS.md`: trạng thái + Known issues.
4. `docs/ROADMAP_LEARNING_HUB.md`: thiết kế đa môn + chi tiết từng phase.
5. `docs/ARCHITECTURE.md` ADR-037: kỹ thuật track/profile.

## 1. Đang ở đâu
- **Phase 0 xong** (nền tảng đa môn, ADR-037).
- **Phase 1 xong** (module **Tiến độ**, ADR-038):
  - Bảng `study_sessions`, `weekly_reviews`, `lab_evidence`, `external_scores`;
  - Backend `backend/hub/modules/progress/{logic,store,router}.py` (`/api/progress/*`: tổng hợp tuần × track, CRUD phiên học/lab/điểm ngoài, self-explain, Weekly Review, export JSON/CSV theo entity `StudySession`/`ExamAttempt`/`Certification`/`Review`);
  - Frontend `frontend/src/modules/progress/Progress.tsx` (`#/progress/overview`, gắn vào thanh module);
  - Test `backend/tests/test_progress.py` (4 test xanh).
- **Phase 2 (AWS DVA-C03) xong** (ADR-038):
  - Hạ tầng: bảng `lessons`, `cards`; `exam_guide.json` (4 domain, 12 task, 72 skill, 11 nhóm dịch vụ) + `AUTHORING_BRIEF.md`; `modules/cert/{content,importer,router}.py`; CLI `cert-check` / `cert-import`; giao diện 5 màn `#/cert/*`; `Exam.tsx` hỗ trợ toggle dịch VI; test `test_cert.py` (4 test xanh).
  - Nội dung đầy đủ (phiên 21): **73 bài học** phủ **72/72 skill** (`topics/*.json`), **216 thẻ SRS song ngữ** (`flashcards/*.json`, 3 thẻ/skill), **308 câu tình huống song ngữ** (`questions/*.json`, 92/80/68/68 theo trọng số domain, 79 câu chọn nhiều `(Choose TWO.)`).
  - Kiểm chứng: `python -m hub cert-check` báo `errors: 0`; 2 lượt AI giải mù độc lập đạt **308/308 khớp đáp án** (`data/normalized/ai_review/aws_dva_c03_questions_review.json`); `python -m hub cert-import AWS_DVA_C03` nhập `73/73` bài học, `216/216` thẻ (+216 SRS), `308/308` câu hỏi ở trạng thái `verified` (`needs_review: 0`).
- **Phase 3 JLPT N4 — gần xong** (phiên 22–23, ADR-039): chọn cấp N5/N4, `hub n4-check`/`n4-import`; 106 ngữ pháp, 181 kanji, **1.057 từ** (Minna 26–50 + "N4 bổ sung", phủ 662/668 danh sách JLPT N4), 40 câu đọc — từ vựng + kanji đã **rà soát 2 vòng** (`ai_review/n4_knowledge_review.json`) và nhập DB thật. **Còn dở: ngân hàng câu ngữ pháp N4** — bản nháp 276 câu/92 điểm ở `data/normalized/grammar_questions/n4/drafts/` (thiếu GRA_N4_057–070, 1 câu trùng, chưa giải mù, chưa nhập DB). Các bước cụ thể: `docs/PROGRESS.md` → Việc tiếp theo mục 4.
- **Phase 4 VSTEP B1 — bản đầu xong** (phiên 22, ADR-040): `#/en/*`, `hub en-check`/`en-import`, 75 câu L/R + 21 đề W/S + 160 thẻ đã nhập DB. **Phase 5**: skill `/tao-cau-hoi`, `/cham-viet-vstep`, `/nhap-udemy` đã có; chờ người dùng đưa nội dung Udemy.
- **Việc tiếp theo (trước đây)**: **Phase 3 JLPT N4** (07/2027: đối chiếu mốc đỗ trên `jlpt.jp`, gỡ cứng N5 trong backend, UI chọn cấp N5/N4, dữ liệu Minna 26–50), **Phase 4 Tiếng Anh VSTEP B1** (`#/en/*`), **Phase 5 nhập Udemy**. (Nếu đổi tên thư mục trên máy chính: đóng IDE, đổi `D:\Japanese` → `D:\LearningHub` và cập nhật shortcut "Learning Hub").

## 2. Quyết định người dùng đã chốt (đừng hỏi lại)
| Ngày | Quyết định |
|---|---|
| 07/12/2026 | **1 Learning Hub, gồm lõi chung và module**. Không tách app theo môn. Thêm ngôn ngữ/chứng chỉ mới bằng profile + nội dung. |
| 07/12/2026 | Build trực tiếp trong repo này (không chỉ viết spec). |
| 07/12/2026 | Quản lý tiến độ = **dashboard nhẹ trong Hub**. Export JSON/CSV theo entity của spec quản lý cá nhân, để sau này đưa sang app quản lý mục tiêu. |
| 07/12/2026 | Tiếng Anh bám **VSTEP bậc 3 (B1)**. JLPT N4 bám **Minna no Nihongo bài 26–50**. |
| 07/12/2026 | Đổi tên thư mục `D:\Japanese` → `D:\LearningHub`, repo `Japanese` → `LearningHub`, app "Learning Hub". Shortcut Desktop/Start Menu: "Learning Hub". |
| 07/12/2026 | AWS dùng **DVA-C03**: DVA-C02 ngừng thi 30/11/2026, đã kiểm trên exam guide chính thức. |

Kế hoạch học của người dùng nằm ở `D:\Personal Development System\Personal_Development_System\`:
- `03_learning_and_certifications.md`, `04_annual_roadmap.md`: lộ trình, mốc thi.
- `06_personal_management_system_spec.md`: entity `StudySession`, `ExamAttempt`, `Certification`, `Review` cho export.
- `07_tracking_templates.md`: mẫu Weekly Review.

Tóm tắt:
- DVA thi cuối 05/2027; N4 thi 07/2027.
- Tiếng Anh 20–30 phút/ngày; tải học 8–12 giờ/tuần; tháng 3 OT cao.
- Chỉ chuyển pha khi mock ổn định + tự giải thích được + có lab.
- Cuối tháng người dùng sẽ mua khoá Udemy và đưa nội dung vào (Phase 5).

## 3. Lưu ý về máy này (quan trọng)
- **Thiếu `data/raw/` và bản chép đề `data/normalized/exams/EXAM_N5_*.json`** (bị gitignore, nằm trên máy cũ).
  - `hub import` sẽ lỗi (`SRC_DRIVE_TONG_HOP_TU_VUNG_N5` chưa đăng ký). **Không chạy `hub import` lên DB thật.**
  - Baseline `pytest tests -q` trên máy này: **80 pass, 61 error, 1 fail** (tăng +8 từ 72 nhờ `test_progress.py` + `test_cert.py`). Tất cả error/fail do thiếu dữ liệu, không phải lỗi code.
- **Kiểm hồi quy trên dữ liệu thật**: `backend/scripts/pytest_realdb.py` (hướng dẫn trong docstring). Chạy trên bản sao `hub.sqlite`, so tập PASSED/FAILED trước/sau khi sửa. Mốc phiên 20: **115 pass / 23 fail / 4 skip**, đúng 23 fail môi trường cũ (không hồi quy).
- DB thật `data/database/hub.sqlite` đã migrate sang schema track. Bản trước migration: `data/database/hub.backup-before-tracks-20261207.sqlite`. Giữ lại đến khi chắc chắn; không commit.
- Server chạy nền qua shortcut "Learning Hub" (`backend/.venv/Scripts/pythonw.exe scripts/launch.py`). Sau khi sửa backend phải dừng `python.exe … -m hub serve` rồi mở lại.
  - **Chỉ dừng đúng tiến trình hub.** Máy có tiến trình khác không liên quan, ví dụ `pythonw … alx-daily-report\wr_guard.py`.
- **Line ending**: file trong working copy là CRLF (index LF, `core.autocrlf`). Script sửa file phải giữ CRLF (đọc bytes, đổi `\r\n`→`\n`, sửa, đổi lại), nếu không diff sẽ đổi cả file.
- Còn sót `D:\Japanese\frontend\node_modules` (bị khoá khi chuyển thư mục; bản ở `D:\LearningHub` đã `npm ci` lại). Người dùng tự xoá; công cụ của Claude không được xoá thư mục này.
- Lịch sử Claude Code của project cũ đã chép từ `~/.claude/projects/d--Japanese` sang `d--LearningHub`.
- Máy không có `gh` CLI.

## 4. Phase 2 — Nội dung AWS DVA-C03: điểm bắt đầu cụ thể
Hạ tầng, API, importer và giao diện đã hoàn tất (ADR-038). Thứ tự biên soạn nội dung tiếp theo theo `data/normalized/cert/aws_dva_c03/AUTHORING_BRIEF.md`:
1. Soạn bài học `topics/<d>_<t>.json` cho 11 task còn lại (`1_1`, `1_2`, `1_3`, `2_1`, `2_3`, `3_1`, `3_2`, `3_3`, `4_1`, `4_2`, `4_3`; đã có `2_2.json` với 8 bài). Mỗi điểm trích nguồn `docs.aws.amazon.com` đã đọc thật.
2. Soạn thẻ SRS `flashcards/<d>_<t>.json` (2–3 thẻ mỗi skill, ~150–200 thẻ cho 72 skill).
3. Soạn câu tình huống `questions/<d>_<t>.json` (mục tiêu ≥300 câu, ~25% chọn nhiều `(Choose TWO.)`), kiểm bằng `python -m hub cert-check <task_id>` đến khi `errors: 0`.
4. Chạy **2 AI giải mù độc lập** (không thấy key và không thấy nhau) → lưu bằng chứng vào `data/normalized/ai_review/aws_dva_c03_questions_review.json`.
5. Chạy `python -m hub cert-import AWS_DVA_C03` (an toàn khi chạy lại, chỉ cập nhật track `AWS_DVA_C03`, không đụng N5).
6. Kiểm `pytest tests/test_tracks.py tests/test_progress.py tests/test_cert.py`, `npm run build`, cập nhật `PROGRESS.md` và commit.

## 5. Phase 2 — AWS DVA-C03: nguồn đã kiểm (07/12/2026)
- Exam guide C03: https://docs.aws.amazon.com/aws-certification/latest/developer-associate-03/developer-associate-03.html. Các trang domain: `…/developer-associate-03-domain1.html` … `domain4.html`. Dịch vụ trong phạm vi: `…/dva-03-in-scope-services.html`.
- 65 câu (50 tính điểm + 15 không), 130 phút (trang chứng chỉ; exam guide không ghi), 100–1000, đỗ 720, chấm bù trừ, 150 USD.
- Domain + task statement: ROADMAP §3 Phase 2. Đã nhập vào profile với key `development`, `security`, `testing_deployment`, `troubleshooting`.
- Official Practice Question Set trên Skill Builder: không có link trực tiếp (trang cần JavaScript). Người dùng tự làm; chỉ nhập điểm.

## 6. Số liệu chưa kiểm chắc
| Mục | Trạng thái | Việc cần làm |
|---|---|---|
| JLPT N4 mốc đỗ 90/180, sàn 38/19 | Từ trích dẫn tìm kiếm; jlpt.jp bảo trì 07/12 | Đối chiếu https://www.jlpt.jp/e/guideline/results.html trước Phase 3 |
| JLPT N4 thời gian 25/55/35 | Đã kiểm (thông báo JEES 2026-2) | — |
| Lịch JLPT 2027 | Chưa công bố (theo lệ: Chủ nhật đầu tháng 7/12) | Kiểm khi đặt `exam_date` |
| VSTEP định dạng + thang B1 | Từ hoatieu.vn (QĐ 729/2015) + tài liệu ĐH Quy Nhơn; chưa có bản moet.gov.vn | Kiểm với trung tâm thi khi đăng ký |
| VSTEP tiêu chí Speaking | Nhãn "độ trôi chảy" không trích được; không có trọng số | Đối chiếu khi làm rubric Phase 4 |

## 7. Known issues mang sang
Chi tiết trong `docs/PROGRESS.md`:
- `test_generated_ids_are_stable` phụ thuộc `PYTHONHASHSEED`; có từ trước phiên 19. Bộ sinh 表記 duyệt `set`. Chưa sửa vì sẽ đổi phương án của câu đã có lịch sử làm bài; cần người dùng quyết.
- Phạm vi bài "26 = N5 bổ sung" còn cứng trong `api._grammar_lessons` / `_lessons_label`; gỡ ở Phase 3.
- Code Nhật chưa chuyển vào `modules/japanese` (cố ý; chuyển dần khi chạm tới, mỗi bước có test).

## 8. Cách làm việc người dùng muốn
- Trả lời và báo cáo bằng **tiếng Việt**, theo mẫu cuối phiên trong CLAUDE.md.
- Tự làm, chỉ hỏi khi thật sự cần người dùng quyết: thay đổi kiến trúc lớn, đổi tên, hoặc thao tác có thể làm mất dữ liệu/phiên làm việc của người dùng.
- Trước khi dừng/tắt tiến trình nào, xác định đúng tiến trình (lọc theo dòng lệnh, không theo tên chung).
- Nội dung học phải chính xác, có nguồn uy tín (ROADMAP §4); AI soạn thì gắn nhãn và kiểm chứng 2 lớp.
