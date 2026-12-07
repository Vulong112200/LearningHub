# HANDOFF — tiếp tục phát triển Learning Hub

Cập nhật: 2026-12-07, cuối phiên 19. Dành cho phiên Claude Code tiếp theo mở project `D:\LearningHub` (và người dùng).

Thứ tự đọc:
1. File này.
2. `CLAUDE.md`: quy tắc bắt buộc.
3. `docs/PROGRESS.md`: trạng thái + Known issues.
4. `docs/ROADMAP_LEARNING_HUB.md`: thiết kế đa môn + chi tiết từng phase.
5. `docs/ARCHITECTURE.md` ADR-037: kỹ thuật track/profile.

## 1. Đang ở đâu
- **Phase 0 xong** (nền tảng đa môn, ADR-037). Đã commit + push lên `https://github.com/Vulong112200/LearningHub` (nhánh `main`, commit cuối `d7006cd`).
- Có sẵn:
  - 4 track `JLPT_N5`, `JLPT_N4`, `VSTEP_B1`, `AWS_DVA_C03`;
  - exam profile `backend/hub/learning/profiles.py`;
  - lọc theo track ở mọi truy vấn thi/thống kê;
  - câu multiple response;
  - đề một khối giờ (AWS);
  - ước lượng `jlpt` / `scaled` / `band10`;
  - API `GET/PATCH /api/tracks`;
  - thanh module Ngôn ngữ / Chứng chỉ / Tiến độ.
- Chỉ module **Tiếng Nhật (N5)** có màn hình. Các module khác chưa có màn hình (quy tắc: không làm màn hình minh hoạ).
- **Việc tiếp theo: Phase 1 — Tiến độ** (§4). Sau đó đến Phase 2 AWS DVA-C03 (thi cuối 05/2027), Phase 3 JLPT N4 (07/2027), Phase 4 VSTEP B1, Phase 5 nhập Udemy.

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
  - Baseline `pytest tests -q` trên máy này: **72 pass, 61 error, 1 fail**. Tất cả error/fail do thiếu dữ liệu, không phải lỗi code.
- **Kiểm hồi quy trên dữ liệu thật**: `backend/scripts/pytest_realdb.py` (hướng dẫn trong docstring). Chạy trên bản sao `hub.sqlite`, so tập PASSED/FAILED trước/sau khi sửa. Mốc phiên 19: **95 pass / 23 fail**, giống code cũ.
- DB thật `data/database/hub.sqlite` đã migrate sang schema track. Bản trước migration: `data/database/hub.backup-before-tracks-20261207.sqlite`. Giữ lại đến khi chắc chắn; không commit.
- Server chạy nền qua shortcut "Learning Hub" (`backend/.venv/Scripts/pythonw.exe scripts/launch.py`). Sau khi sửa backend phải dừng `python.exe … -m hub serve` rồi mở lại.
  - **Chỉ dừng đúng tiến trình hub.** Máy có tiến trình khác không liên quan, ví dụ `pythonw … alx-daily-report\wr_guard.py`.
- **Line ending**: file trong working copy là CRLF (index LF, `core.autocrlf`). Script sửa file phải giữ CRLF (đọc bytes, đổi `\r\n`→`\n`, sửa, đổi lại), nếu không diff sẽ đổi cả file.
- Còn sót `D:\Japanese\frontend\node_modules` (bị khoá khi chuyển thư mục; bản ở `D:\LearningHub` đã `npm ci` lại). Người dùng tự xoá; công cụ của Claude không được xoá thư mục này.
- Lịch sử Claude Code của project cũ đã chép từ `~/.claude/projects/d--Japanese` sang `d--LearningHub`.
- Máy không có `gh` CLI.

## 4. Phase 1 — Tiến độ: điểm bắt đầu cụ thể
Thiết kế đầy đủ ở ROADMAP §3 Phase 1. Gợi ý thứ tự làm:
1. `db.py`: bảng `study_sessions`, `weekly_reviews`, `lab_evidence` (DDL trong ROADMAP).
2. `backend/hub/modules/progress/router.py` (module mới đầu tiên theo ADR-037), gắn bằng `app.include_router` trong `create_app`. Endpoints:
   - tổng hợp tuần × track: giờ `auto` từ `repo.activity(conn, since, track)` + `analytics.active_seconds`, cộng giờ `manual`, so với `tracks.weekly_target_hours`;
   - CRUD phiên học thủ công, weekly review, lab evidence;
   - export JSON/CSV.
3. Dữ liệu chưa nhập trả `null` và hiển thị "chưa nhập", **không bao giờ là 0** (spec quản lý cá nhân §6).
4. Frontend `frontend/src/modules/progress/`, thêm module vào `MODULES` trong `App.tsx` (`group: 'progress'`, prefix `progress`).
   - Trang: đếm ngược ngày thi (`tracks.exam_date`, chỉnh tại chỗ qua `PATCH /api/tracks`), giờ học theo tuần, xu hướng mock (`repo.attempt_trend(track=…)`, có `readiness`), checklist chuyển pha, form Weekly Review.
   - **Đọc skill `dataviz` trước khi vẽ biểu đồ.**
5. Test `backend/tests/test_progress.py` theo mẫu `test_tracks.py` (DB tự dựng, không cần dữ liệu gốc).
6. Xong: cập nhật PROGRESS (phiên 20), ADR-038, DATA_DICTIONARY, CLAUDE.md. Commit tiếng Việt khi pytest + `npm run build` xanh.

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
