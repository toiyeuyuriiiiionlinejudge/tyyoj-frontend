import React, { createContext, useContext, useEffect, useState, useMemo } from 'react';
import { useAuth } from './AuthContext';

export type Language = 'vi' | 'en';

export interface I18nContextType {
  lang: Language;
  setLang: (lang: Language) => void;
  t: (key: string, params?: Record<string, string | number>) => string;
}

const translations: Record<Language, Record<string, string>> = {
  vi: {
    // Nav
    'nav.problems': 'Bài tập',
    'nav.submissions': 'Bài nộp',
    'nav.status': 'Máy chấm',
    'nav.contests': 'Kỳ thi',
    'nav.rankings': 'Bảng xếp hạng',
    'nav.organizations': 'Tổ chức',
    'nav.blog': 'Bài viết',
    'nav.about': 'Giới thiệu',
    'nav.admin': 'Quản trị',
    'nav.signin': 'Đăng nhập',
    'nav.signout': 'Đăng xuất',
    'nav.profile': 'Hồ sơ',
    'nav.settings': 'Cài đặt',
    'nav.liveide': 'Live IDE',

    // Home
    'home.hero_title': 'Hệ Thống Luyện Tập & Chấm Điểm Lập Trình Thi Đấu',
    'home.hero_sub': 'Nền tảng trực tuyến chuẩn quốc tế dành cho học sinh, sinh viên và cộng đồng đam mê giải thuật tại Việt Nam.',
    'home.explore_problems': 'Khám phá bài tập',
    'home.view_contests': 'Xem các kỳ thi',
    'home.fast_judge_title': 'Máy chấm tự động siêu tốc',
    'home.fast_judge_desc': 'Cách ly đa tầng ptrace + seccomp + Linux namespaces đảm bảo an toàn, công bằng và kết quả chính xác tuyệt đối.',
    'home.realtime_title': 'Cập nhật thời gian thực',
    'home.realtime_desc': 'Luồng sự kiện Socket.IO phát trực tiếp kết quả từng testcase và bảng xếp hạng tức thì không cần tải lại trang.',
    'home.latex_title': 'Hỗ trợ KaTeX & LaTeX toàn diện',
    'home.latex_desc': 'Hiển thị công thức toán học và biểu đồ hình học mượt mà 100% offline không phụ thuộc mạng ngoài.',

    // Problems
    'problems.title': 'Kho Bài Tập Thuật Toán',
    'problems.subtitle': 'Rèn luyện tư duy lập trình và kỹ năng giải quyết vấn đề từ cơ bản đến nâng cao',
    'problems.search_placeholder': 'Tìm kiếm bài tập theo mã hoặc tên...',
    'problems.code': 'Mã bài',
    'problems.name': 'Tên bài',
    'problems.points': 'Điểm',
    'problems.solved': 'Đã giải',
    'problems.difficulty': 'Độ khó',
    'problems.all_difficulties': 'Tất cả độ khó',
    'problems.category': 'Phân loại',
    'problems.empty': 'Không tìm thấy bài tập nào phù hợp.',

    // Problem Detail
    'problem.statement': 'Đề bài',
    'problem.input': 'Đầu vào',
    'problem.output': 'Đầu ra',
    'problem.constraints': 'Giới hạn',
    'problem.samples': 'Ví dụ mẫu',
    'problem.sample_input': 'Đầu vào mẫu',
    'problem.sample_output': 'Đầu ra mẫu',
    'problem.submit': 'Nộp bài',
    'problem.language': 'Ngôn ngữ',
    'problem.source_code': 'Mã nguồn',
    'problem.submitting': 'Đang nộp...',
    'problem.submit_button': 'Nộp bài giải',
    'problem.time_limit': 'Thời gian chạy',
    'problem.memory_limit': 'Bộ nhớ tối đa',
    'problem.author': 'Tác giả',
    'problem.editorial': 'Lời giải tham khảo',

    // Submissions
    'submissions.title': 'Danh Sách Bài Nộp',
    'submissions.subtitle': 'Luồng đánh giá bài nộp và phán quyết chấm tự động theo thời gian thực',
    'submissions.id': 'Mã số',
    'submissions.user': 'Thí sinh',
    'submissions.problem': 'Bài tập',
    'submissions.language': 'Ngôn ngữ',
    'submissions.verdict': 'Kết quả',
    'submissions.score': 'Điểm',
    'submissions.time': 'Thời gian',
    'submissions.memory': 'Bộ nhớ',
    'submissions.submitted_at': 'Thời gian nộp',
    'submissions.actions': 'Thao tác',
    'submissions.rejudge': 'Chấm lại',
    'submissions.view_source': 'Xem mã nguồn',
    'submissions.empty': 'Chưa có bài nộp nào được ghi nhận.',

    // Judge Status
    'status.title': 'Trạng Thái Máy Chấm (Judge Servers)',
    'status.subtitle': 'Theo dõi hoạt động, độ trễ và khả năng biên dịch của các máy chấm tự động trong cụm',
    'status.server_name': 'Tên máy chấm',
    'status.state': 'Trạng thái',
    'status.online': 'Hoạt động',
    'status.offline': 'Ngoại tuyến',
    'status.languages': 'Ngôn ngữ hỗ trợ',
    'status.telemetry': 'Thông số kỹ thuật (Chỉ Quản trị viên)',
    'status.ping': 'Độ trễ (Ping)',
    'status.load': 'Tải hệ thống',
    'status.uptime': 'Thời gian khởi động',
    'status.storage': 'Thư mục lưu trữ testcase',
    'status.slots': 'Số luồng chấm đồng thời',
    'status.blocked': 'Trạng thái khóa',
    'status.not_blocked': 'Bình thường',
    'status.is_blocked': 'Bị tạm khóa',
    'status.public_notice': 'Thông tin chi tiết hạ tầng nội bộ được bảo vệ và ẩn đối với người dùng thông thường.',

    // Contests
    'contests.title': 'Các Kỳ Thi Lập Trình',
    'contests.subtitle': 'Tham gia tranh tài, kiểm tra trình độ và cải thiện điểm xếp hạng Elo',
    'contests.scoreboard': 'Bảng xếp hạng trực tiếp',
    'contests.register': 'Đăng ký tham gia',
    'contests.registered': 'Đã đăng ký',
    'contests.virtual': 'Thi ảo (Virtual)',
    'contests.freeze_notice': 'Bảng xếp hạng đang bị đóng băng nhằm tăng tính kịch tính ở chặng cuối!',
    'contests.empty': 'Hiện không có kỳ thi nào đang mở.',

    // Rankings
    'rankings.title': 'Bảng Xếp Hạng Thí Sinh',
    'rankings.subtitle': 'Tôn vinh các lập trình viên xuất sắc nhất trên hệ thống TYYOJ',
    'rankings.rank': 'Thứ hạng',
    'rankings.user': 'Người dùng',
    'rankings.points': 'Tổng điểm',
    'rankings.rating': 'Xếp hạng (Elo)',
    'rankings.perf_points': 'Điểm hiệu năng',

    // User Profile
    'profile.title': 'Hồ Sơ Cá Nhân',
    'profile.rating': 'Chỉ số Rating',
    'profile.points': 'Điểm tích lũy',
    'profile.perf_points': 'Điểm hiệu năng (PP)',
    'profile.solved_count': 'Bài toán đã giải',
    'profile.joined': 'Ngày tham gia',
    'profile.solved_problems': 'Danh sách bài đã giải thành công (AC)',
    'profile.no_solved': 'Chưa giải quyết thành công bài tập nào.',
    'profile.recent_submissions': 'Các bài nộp gần đây',
    'profile.no_submissions': 'Chưa có bài nộp nào.',
    'profile.about': 'Giới thiệu bản thân',
    'profile.no_about': 'Chưa có thông tin giới thiệu.',
    'profile.save': 'Lưu thay đổi',
    'profile.saving': 'Đang lưu...',
    'profile.save_success': 'Đã cập nhật thành công!',
    'profile.theme_settings': 'Cài đặt giao diện',
    'profile.lang_settings': 'Cài đặt ngôn ngữ',
    'profile.not_found': 'Không tìm thấy người dùng',
    'profile.not_found_desc': 'Hồ sơ người dùng này không tồn tại hoặc đã bị khóa.',

    // Organizations
    'orgs.title': 'Các Tổ Chức & Câu Lạc Bộ',
    'orgs.subtitle': 'Gia nhập cộng đồng trường học, câu lạc bộ tin học hoặc nhóm nghiên cứu',
    'orgs.members': 'Thành viên',
    'orgs.join': 'Tham gia tổ chức',
    'orgs.joined': 'Đã tham gia',

    // Blog
    'blog.title': 'Bài Viết & Hướng Dẫn Giải (Editorials)',
    'blog.subtitle': 'Phân tích thuật toán chính thức, thông báo và tin tức cộng đồng',
    'blog.by': 'Bởi',

    // About
    'about.title': 'Về Toi Yêu Yuriiiii Online Judge (TYYOJ)',
    'about.subtitle': 'Nền tảng luyện tập thuật toán tự do, mã nguồn mở và chuẩn mực',
    'about.rules': 'Nội quy & Thể lệ thi',
    'about.faq': 'Câu hỏi thường gặp',

    // Auth
    'auth.signin': 'Đăng Nhập',
    'auth.signup': 'Đăng Ký Tài Khoản',
    'auth.username': 'Tên người dùng',
    'auth.email': 'Địa chỉ email',
    'auth.password': 'Mật khẩu',
    'auth.confirm_password': 'Xác nhận mật khẩu',
    'auth.signin_btn': 'Đăng nhập vào hệ thống',
    'auth.signup_btn': 'Đăng ký tài khoản',
    'auth.no_account': 'Chưa có tài khoản? Đăng ký ngay',
    'auth.have_account': 'Đã có tài khoản? Đăng nhập ngay',
    'auth.req_len': 'Ít nhất 8 ký tự',
    'auth.req_upper': 'Chứa ít nhất 1 chữ hoa (A-Z)',
    'auth.req_lower': 'Chứa ít nhất 1 chữ thường (a-z)',
    'auth.req_digit': 'Chứa ít nhất 1 chữ số (0-9)',
    'auth.req_special': 'Chứa ít nhất 1 ký tự đặc biệt (!@#$%^&*...)',
    'auth.req_match': 'Mật khẩu xác nhận trùng khớp',

    // Live IDE
    'ide.title': 'Live IDE - Trình Thực Thi Trực Tuyến',
    'ide.subtitle': 'Môi trường thử nghiệm mã nguồn an toàn cách ly Podman',
    'ide.language': 'Ngôn ngữ',
    'ide.run': 'Chạy mã',
    'ide.running': 'Đang thực thi...',
    'ide.stdin': 'Đầu vào (Stdin)',
    'ide.stdout': 'Đầu ra (Stdout)',
    'ide.stderr': 'Lỗi (Stderr)',
    'ide.time_limit': 'Giới hạn thời gian (s)',
    'ide.memory_limit': 'Giới hạn bộ nhớ (MB)',
    'ide.verdict': 'Kết quả',
    'ide.runtime': 'Thời gian',
    'ide.memory': 'Bộ nhớ',
    'ide.custom_test': 'Chạy thử nghiệm (Live IDE)',
    'ide.locked_limits': 'Áp dụng giới hạn bài tập',
    'ide.load_sample': 'Nạp test mẫu',
    'ide.empty_output': 'Chưa có kết quả chạy',

    // Admin
    'admin.title': 'Bảng Điều Khiển Quản Trị Hệ Thống',
    'admin.users': 'Quản lý người dùng',
    'admin.judges': 'Máy chấm',
    'admin.submissions': 'Bài nộp',
    'admin.system_info': 'Thông tin hệ thống',
    'admin.overview': 'Tổng quan & Thống kê',
    'admin.problems': 'Quản lý bài tập',
    'admin.contests': 'Quản lý kỳ thi',
    'admin.organizations': 'Quản lý tổ chức',
    'admin.blogs': 'Quản lý bài viết',
    'admin.users_roles': 'Người dùng & Phân quyền',
    'admin.judges_langs': 'Máy chấm & Ngôn ngữ',
    'admin.tickets_config': 'Hỗ trợ & Cấu hình',
    'admin.add_problem': 'Thêm bài tập mới',
    'admin.add_contest': 'Thêm kỳ thi mới',
    'admin.add_org': 'Thêm tổ chức mới',
    'admin.add_blog': 'Tạo bài viết mới',
    'admin.add_judge': 'Đăng ký máy chấm',
    'admin.kpi_users': 'Tổng người dùng',
    'admin.kpi_active': 'Hoạt động (24h)',
    'admin.kpi_banned': 'Tài khoản bị cấm',
    'admin.kpi_muted': 'Bị khóa chat',
    'admin.kpi_problems': 'Bài tập',
    'admin.kpi_contests': 'Kỳ thi',
    'admin.kpi_orgs': 'Tổ chức',
    'admin.kpi_blogs': 'Bài viết',
    'admin.kpi_tickets': 'Yêu cầu mở',
    'admin.kpi_judges': 'Máy chấm kết nối',
    'admin.rejudge': 'Chấm lại',
    'admin.abort': 'Hủy bài nộp',
    'admin.ban': 'Cấm',
    'admin.unban': 'Mở cấm',
    'admin.mute': 'Khóa chat',
    'admin.unmute': 'Mở khóa chat',
    'admin.staff': 'Nhân viên',
    'admin.superuser': 'Quản trị viên',
    'admin.toggle_staff': 'Đổi quyền Staff',
    'admin.permissions': 'Phân quyền',
    'admin.impersonate': 'Đăng nhập giả lập',
    'admin.impersonate_stop': 'Thoát giả lập',
    'admin.activity_14d': 'Lượng nộp bài 14 ngày qua',
    'admin.verdict_distribution': 'Phân bố kết quả chấm',
    'admin.site_config': 'Cấu hình trang web',
    'admin.save_config': 'Lưu cấu hình',
    'admin.block_judge': 'Chặn máy chấm',
    'admin.unblock_judge': 'Bỏ chặn máy chấm',
    'admin.close_ticket': 'Đóng yêu cầu',
    'admin.reply_ticket': 'Trả lời yêu cầu',

    // Footer
    'footer.desc': 'Hệ thống chấm thi và luyện tập thuật toán trực tuyến hiện đại.',
    'footer.rights': 'Bảo lưu mọi quyền.',
    'footer.license': 'Giấy phép AGPL-3.0',
    'footer.about': 'Giới thiệu',
    'footer.rules': 'Quy định & FAQ',
    'footer.privacy': 'Điều khoản & Bảo mật',

    // Translations Management
    'translations.title': 'Bản Dịch Nội Dung',
    'translations.manage': 'Quản lý bản dịch',
    'translations.add': 'Thêm bản dịch',
    'translations.edit': 'Chỉnh sửa bản dịch',
    'translations.language': 'Ngôn ngữ',
    'translations.select_lang': 'Chọn ngôn ngữ',
    'translations.name': 'Tên / Tiêu đề',
    'translations.description': 'Mô tả / Đề bài',
    'translations.input_format': 'Định dạng đầu vào',
    'translations.output_format': 'Định dạng đầu ra',
    'translations.constraints': 'Giới hạn',
    'translations.notes': 'Ghi chú',
    'translations.editorial': 'Lời giải tham khảo',
    'translations.rules': 'Thể lệ & Quy định',
    'translations.about': 'Giới thiệu tổ chức',
    'translations.notice': 'Thông báo tổ chức',
    'translations.summary': 'Tóm tắt bài viết',
    'translations.content': 'Nội dung chi tiết',
    'translations.preview': 'Xem trước (KaTeX)',
    'translations.save': 'Lưu bản dịch',
    'translations.delete': 'Xóa bản dịch',
    'translations.saving': 'Đang lưu...',
    'translations.deleting': 'Đang xóa...',
    'translations.confirm_delete': 'Bạn có chắc chắn muốn xóa bản dịch này?',
    'translations.close': 'Đóng',
    'translations.success': 'Lưu bản dịch thành công!',
    'translations.delete_success': 'Đã xóa bản dịch thành công!',
    'translations.error': 'Có lỗi xảy ra khi lưu bản dịch.',
    'translations.switch_lang': 'Đổi ngôn ngữ',
  },
  en: {
    // Nav
    'nav.problems': 'Problems',
    'nav.submissions': 'Submissions',
    'nav.status': 'Judges',
    'nav.contests': 'Contests',
    'nav.rankings': 'Rankings',
    'nav.organizations': 'Groups',
    'nav.blog': 'Blog',
    'nav.about': 'About',
    'nav.admin': 'Admin',
    'nav.signin': 'Sign In',
    'nav.signout': 'Sign Out',
    'nav.profile': 'Profile',
    'nav.settings': 'Settings',
    'nav.liveide': 'Live IDE',

    // Home
    'home.hero_title': 'Competitive Programming & Automated Evaluation Platform',
    'home.hero_sub': 'International standard online judge designed for students, educators, and algorithmic problem-solving communities.',
    'home.explore_problems': 'Explore Problems',
    'home.view_contests': 'View Contests',
    'home.fast_judge_title': 'Blazing-Fast Automated Judge',
    'home.fast_judge_desc': 'Multi-tiered sandbox isolation via ptrace + seccomp + Linux namespaces ensures security, fairness, and deterministic execution.',
    'home.realtime_title': 'Real-Time Telemetry',
    'home.realtime_desc': 'Socket.IO live event streams deliver testcase verdicts and contest scoreboards instantly without page reloads.',
    'home.latex_title': 'Offline KaTeX & LaTeX Rendering',
    'home.latex_desc': 'Beautiful mathematical formulas and algorithmic statements rendered 100% offline with zero external CDN dependencies.',

    // Problems
    'problems.title': 'Algorithmic Problem Archive',
    'problems.subtitle': 'Sharpen your analytical problem-solving and programming skills from foundational to advanced',
    'problems.search_placeholder': 'Search problems by code or title...',
    'problems.code': 'Code',
    'problems.name': 'Name',
    'problems.points': 'Points',
    'problems.solved': 'Solved',
    'problems.difficulty': 'Difficulty',
    'problems.all_difficulties': 'All Difficulties',
    'problems.category': 'Category',
    'problems.empty': 'No matching problems found.',

    // Problem Detail
    'problem.statement': 'Problem Statement',
    'problem.input': 'Input Format',
    'problem.output': 'Output Format',
    'problem.constraints': 'Constraints',
    'problem.samples': 'Sample Testcases',
    'problem.sample_input': 'Sample Input',
    'problem.sample_output': 'Sample Output',
    'problem.submit': 'Submit Solution',
    'problem.language': 'Language',
    'problem.source_code': 'Source Code',
    'problem.submitting': 'Submitting...',
    'problem.submit_button': 'Submit Solution',
    'problem.time_limit': 'Time Limit',
    'problem.memory_limit': 'Memory Limit',
    'problem.author': 'Author',
    'problem.editorial': 'Editorial',

    // Submissions
    'submissions.title': 'Live Submissions Queue',
    'submissions.subtitle': 'Real-time submission evaluation stream and automated judge verdicts',
    'submissions.id': 'ID',
    'submissions.user': 'User',
    'submissions.problem': 'Problem',
    'submissions.language': 'Language',
    'submissions.verdict': 'Verdict',
    'submissions.score': 'Score',
    'submissions.time': 'Time',
    'submissions.memory': 'Memory',
    'submissions.submitted_at': 'Submitted At',
    'submissions.actions': 'Actions',
    'submissions.rejudge': 'Rejudge',
    'submissions.view_source': 'View Source',
    'submissions.empty': 'No submissions recorded yet.',

    // Judge Status
    'status.title': 'Judge Servers Status',
    'status.subtitle': 'Monitor operational health, compiler suites, and real-time responsiveness of cluster judges',
    'status.server_name': 'Judge Name',
    'status.state': 'State',
    'status.online': 'Online',
    'status.offline': 'Offline',
    'status.languages': 'Supported Languages',
    'status.telemetry': 'Cluster Telemetry (Staff / Admin Only)',
    'status.ping': 'Ping Latency',
    'status.load': 'System Load',
    'status.uptime': 'Start Time',
    'status.storage': 'Problem Testcase Storage Root',
    'status.slots': 'Grading Concurrency Slots',
    'status.blocked': 'Judge Block State',
    'status.not_blocked': 'Active',
    'status.is_blocked': 'Blocked',
    'status.public_notice': 'Internal infrastructure telemetry is strictly redacted for regular users and guests.',

    // Contests
    'contests.title': 'Programming Contests',
    'contests.subtitle': 'Compete in rated rounds, challenge your limits, and climb the Elo rating ladder',
    'contests.scoreboard': 'Live Scoreboard',
    'contests.register': 'Register for Contest',
    'contests.registered': 'Registered',
    'contests.virtual': 'Virtual Participation',
    'contests.freeze_notice': 'Scoreboard is frozen during the final hour to heighten anticipation for the final results!',
    'contests.empty': 'No contests currently active.',

    // Rankings
    'rankings.title': 'Global Rankings',
    'rankings.subtitle': 'Celebrating top algorithmic competitors and problem solvers on TYYOJ',
    'rankings.rank': 'Rank',
    'rankings.user': 'User',
    'rankings.points': 'Total Points',
    'rankings.rating': 'Rating (Elo)',
    'rankings.perf_points': 'Performance Points',

    // User Profile
    'profile.title': 'User Profile',
    'profile.rating': 'Elo Rating',
    'profile.points': 'Total Points',
    'profile.perf_points': 'Performance Points (PP)',
    'profile.solved_count': 'Problems Solved',
    'profile.joined': 'Date Joined',
    'profile.solved_problems': 'Solved Problems (Accepted)',
    'profile.no_solved': 'No problems solved yet.',
    'profile.recent_submissions': 'Recent Submissions',
    'profile.no_submissions': 'No submissions recorded.',
    'profile.about': 'Biography / About',
    'profile.no_about': 'No bio provided.',
    'profile.save': 'Save Changes',
    'profile.saving': 'Saving...',
    'profile.save_success': 'Updated successfully!',
    'profile.theme_settings': 'Theme Settings',
    'profile.lang_settings': 'Language Settings',
    'profile.not_found': 'User Not Found',
    'profile.not_found_desc': 'The requested user profile does not exist or has been removed.',

    // Organizations
    'orgs.title': 'Organizations & Clubs',
    'orgs.subtitle': 'Join your school, university, coding club, or competitive programming team',
    'orgs.members': 'Members',
    'orgs.join': 'Join Organization',
    'orgs.joined': 'Joined',

    // Blog
    'blog.title': 'Community Blog & Contest Editorials',
    'blog.subtitle': 'Official problem walkthroughs, algorithmic tutorials, and platform updates',
    'blog.by': 'By',

    // About
    'about.title': 'About Toi Yêu Yuriiiii Online Judge (TYYOJ)',
    'about.subtitle': 'Modern, libre, and standards-compliant competitive programming platform',
    'about.rules': 'Rules & Code of Conduct',
    'about.faq': 'Frequently Asked Questions',

    // Auth
    'auth.signin': 'Sign In',
    'auth.signup': 'Create an Account',
    'auth.username': 'Username',
    'auth.email': 'Email Address',
    'auth.password': 'Password',
    'auth.confirm_password': 'Confirm Password',
    'auth.signin_btn': 'Sign In to Account',
    'auth.signup_btn': 'Create Account',
    'auth.no_account': 'Don’t have an account? Sign up here',
    'auth.have_account': 'Already have an account? Sign in here',
    'auth.req_len': 'At least 8 characters long',
    'auth.req_upper': 'Contains at least 1 uppercase letter (A-Z)',
    'auth.req_lower': 'Contains at least 1 lowercase letter (a-z)',
    'auth.req_digit': 'Contains at least 1 number (0-9)',
    'auth.req_special': 'Contains at least 1 special character (!@#$%^&*...)',
    'auth.req_match': 'Passwords match',

    // Live IDE
    'ide.title': 'Live IDE - Online Code Runner',
    'ide.subtitle': 'Secure Podman-isolated code execution sandbox',
    'ide.language': 'Language',
    'ide.run': 'Run Code',
    'ide.running': 'Executing...',
    'ide.stdin': 'Standard Input (Stdin)',
    'ide.stdout': 'Standard Output (Stdout)',
    'ide.stderr': 'Standard Error (Stderr)',
    'ide.time_limit': 'Time Limit (s)',
    'ide.memory_limit': 'Memory Limit (MB)',
    'ide.verdict': 'Verdict',
    'ide.runtime': 'Runtime',
    'ide.memory': 'Memory',
    'ide.custom_test': 'Run Custom Test (Live IDE)',
    'ide.locked_limits': 'Problem limits locked',
    'ide.load_sample': 'Load Sample',
    'ide.empty_output': 'No execution output yet',

    // Admin
    'admin.title': 'System Administration Console',
    'admin.users': 'User Management',
    'admin.judges': 'Judge Servers',
    'admin.submissions': 'Submissions',
    'admin.system_info': 'System Info',
    'admin.overview': 'Overview & Analytics',
    'admin.problems': 'Problems Management',
    'admin.contests': 'Contests Management',
    'admin.organizations': 'Organizations Management',
    'admin.blogs': 'Blog Management',
    'admin.users_roles': 'Users & Roles',
    'admin.judges_langs': 'Judges & Languages',
    'admin.tickets_config': 'Tickets & Configuration',
    'admin.add_problem': 'Create Problem',
    'admin.add_contest': 'Create Contest',
    'admin.add_org': 'Create Organization',
    'admin.add_blog': 'Create Blog Post',
    'admin.add_judge': 'Register Judge Server',
    'admin.kpi_users': 'Total Users',
    'admin.kpi_active': 'Active (24h)',
    'admin.kpi_banned': 'Banned Users',
    'admin.kpi_muted': 'Muted Users',
    'admin.kpi_problems': 'Problems',
    'admin.kpi_contests': 'Contests',
    'admin.kpi_orgs': 'Organizations',
    'admin.kpi_blogs': 'Blog Posts',
    'admin.kpi_tickets': 'Open Tickets',
    'admin.kpi_judges': 'Connected Judges',
    'admin.rejudge': 'Rejudge',
    'admin.abort': 'Abort',
    'admin.ban': 'Ban',
    'admin.unban': 'Unban',
    'admin.mute': 'Mute',
    'admin.unmute': 'Unmute',
    'admin.staff': 'Staff',
    'admin.superuser': 'Superuser',
    'admin.toggle_staff': 'Toggle Staff',
    'admin.permissions': 'Permissions',
    'admin.impersonate': 'Impersonate User',
    'admin.impersonate_stop': 'Stop Impersonating',
    'admin.activity_14d': '14-Day Submission Volume',
    'admin.verdict_distribution': 'Verdict Distribution',
    'admin.site_config': 'Site Configuration',
    'admin.save_config': 'Save Settings',
    'admin.block_judge': 'Block Judge',
    'admin.unblock_judge': 'Unblock Judge',
    'admin.close_ticket': 'Close Ticket',
    'admin.reply_ticket': 'Reply to Ticket',

    // Footer
    'footer.desc': 'Modern competitive programming and automated grading platform.',
    'footer.rights': 'All rights reserved.',
    'footer.license': 'AGPL-3.0 License',
    'footer.about': 'About',
    'footer.rules': 'Rules & FAQ',
    'footer.privacy': 'Terms & Privacy',

    // Translations Management
    'translations.title': 'Content Translations',
    'translations.manage': 'Manage Translations',
    'translations.add': 'Add Translation',
    'translations.edit': 'Edit Translation',
    'translations.language': 'Language',
    'translations.select_lang': 'Select Language',
    'translations.name': 'Name / Title',
    'translations.description': 'Description / Statement',
    'translations.input_format': 'Input Format',
    'translations.output_format': 'Output Format',
    'translations.constraints': 'Constraints',
    'translations.notes': 'Notes',
    'translations.editorial': 'Editorial Walkthrough',
    'translations.rules': 'Rules & Regulations',
    'translations.about': 'About Organization',
    'translations.notice': 'Organization Notice',
    'translations.summary': 'Post Summary',
    'translations.content': 'Detailed Content',
    'translations.preview': 'Live Preview (KaTeX)',
    'translations.save': 'Save Translation',
    'translations.delete': 'Delete Translation',
    'translations.saving': 'Saving...',
    'translations.deleting': 'Deleting...',
    'translations.confirm_delete': 'Are you sure you want to delete this translation?',
    'translations.close': 'Close',
    'translations.success': 'Translation saved successfully!',
    'translations.delete_success': 'Translation deleted successfully!',
    'translations.error': 'An error occurred while saving the translation.',
    'translations.switch_lang': 'Switch Language',
  },
};

const I18nContext = createContext<I18nContextType | undefined>(undefined);

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, token } = useAuth();
  const [lang, setLangState] = useState<Language>(() => {
    const saved = localStorage.getItem('tyyoj-lang');
    if (saved === 'vi' || saved === 'en') return saved;
    return 'vi';
  });

  const setLang = (newLang: Language) => {
    setLangState(newLang);
    localStorage.setItem('tyyoj-lang', newLang);

    // Sync to backend user profile if authenticated
    if (token) {
      fetch('/api/v2/auth/me', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ language: newLang }),
      }).catch(() => {});
    }
  };

  useEffect(() => {
    if (user && (user as any).language) {
      const userLang = (user as any).language;
      if (userLang === 'vi' || userLang === 'en') {
        setLangState(userLang);
        localStorage.setItem('tyyoj-lang', userLang);
      }
    }
  }, [user]);

  const t = useMemo(() => {
    return (key: string, params?: Record<string, string | number>): string => {
      let text = translations[lang]?.[key] || translations.vi[key] || key;
      if (params) {
        Object.entries(params).forEach(([k, v]) => {
          text = text.replace(new RegExp(`{${k}}`, 'g'), String(v));
        });
      }
      return text;
    };
  }, [lang]);

  return (
    <I18nContext.Provider value={{ lang, setLang, t }}>
      {children}
    </I18nContext.Provider>
  );
};

export const useI18n = (): I18nContextType => {
  const context = useContext(I18nContext);
  if (!context) {
    throw new Error('useI18n must be used within a LanguageProvider');
  }
  return context;
};
