// Writes the invented test processes.
import './grids.mjs';
import { writeFileSync } from 'node:fs';
const here = new URL('.', import.meta.url).pathname;
const lang = 'vi';
const step = (id, name, role, stage = '') => ({ id, name, role, stage, description: `Mô tả cho việc: ${name.toLowerCase()}.`, inputs: ['Hồ sơ liên quan'], outputs: ['Biên bản ghi nhận'] });

const purchase = {
  version: 1,
  lang,
  title: 'Phê duyệt mua sắm thiết bị văn phòng',
  summary: 'Từ khi có đề nghị mua đến khi thanh toán xong.',
  roles: [{ id: 'nv', name: 'Người đề nghị' }, { id: 'tbp', name: 'Trưởng bộ phận' }, { id: 'kt', name: 'Kế toán' }, { id: 'gd', name: 'Giám đốc' }],
  starts: [{ id: 's', name: 'Cần mua thiết bị' }],
  steps: [step('dn', 'Lập phiếu đề nghị mua', 'nv'), step('bg', 'Lấy ba báo giá', 'nv'), step('dat', 'Đặt hàng', 'kt'), step('nhan', 'Nhận và kiểm hàng', 'nv'), step('tt', 'Thanh toán', 'kt')],
  decisions: [
    { id: 'd1', name: 'Trưởng bộ phận có đồng ý không?', decider: 'tbp', outcomes: [{ label: 'Đồng ý', to: 'bg' }, { label: 'Cần bổ sung', to: 'dn', loop: true, limit: 2 }, { label: 'Từ chối', to: 'huy' }] },
    { id: 'd2', name: 'Giá trị trên 50 triệu?', decider: 'kt', outcomes: [{ label: 'Trên 50 triệu', to: 'd3' }, { label: 'Từ 50 triệu trở xuống', to: 'dat' }] },
    { id: 'd3', name: 'Giám đốc có duyệt không?', decider: 'gd', outcomes: [{ label: 'Duyệt', to: 'dat' }, { label: 'Không duyệt', to: 'huy' }] },
    { id: 'd4', name: 'Hàng có đúng và đủ không?', decider: 'nv', outcomes: [{ label: 'Đúng', to: 'tt' }, { label: 'Sai hoặc thiếu', to: 'dat', loop: true }] },
  ],
  ends: [{ id: 'xong', name: 'Đã mua xong' }, { id: 'huy', name: 'Không mua' }],
  connections: [{ from: 's', to: 'dn' }, { from: 'dn', to: 'd1' }, { from: 'bg', to: 'd2' }, { from: 'dat', to: 'nhan' }, { from: 'nhan', to: 'd4' }, { from: 'tt', to: 'xong' }],
};

// About thirty steps with long names, several decisions and loops.
const names = [
  'Tiếp nhận yêu cầu triển khai hệ thống quản lý kho từ khách hàng doanh nghiệp',
  'Khảo sát hiện trạng quy trình xuất nhập tồn tại các chi nhánh ở miền Trung và miền Nam',
  'Phỏng vấn người dùng chủ chốt để ghi nhận những vướng mắc thường gặp hằng ngày',
  'Tổng hợp biên bản khảo sát và thống nhất phạm vi công việc với các bên',
  'Lập phương án kỹ thuật kèm dự toán chi phí và kế hoạch bố trí nhân sự',
  'Soạn thảo hợp đồng nguyên tắc và các phụ lục về bảo mật thông tin',
  'Thu tiền tạm ứng đợt một theo đúng điều khoản đã ký trong hợp đồng',
  'Thành lập nhóm dự án và phân công người chịu trách nhiệm từng hạng mục',
  'Chuẩn hoá danh mục hàng hoá, đơn vị tính và mã vị trí trong kho',
  'Làm sạch dữ liệu tồn kho đầu kỳ được chuyển từ các bảng tính cũ',
  'Cấu hình quyền truy cập cho thủ kho, kế toán kho và quản lý chi nhánh',
  'Thiết kế mẫu phiếu nhập, phiếu xuất và biên bản kiểm kê theo yêu cầu',
  'Cài đặt môi trường thử nghiệm và nạp dữ liệu mẫu để chạy kiểm tra',
  'Chạy kiểm thử nội bộ toàn bộ luồng nghiệp vụ từ nhập hàng đến trả hàng',
  'Khắc phục các lỗi được ghi nhận trong đợt kiểm thử nội bộ',
  'Tổ chức tập huấn cho thủ kho tại từng chi nhánh kèm tài liệu hướng dẫn',
  'Người dùng chạy thử song song với cách làm cũ trong hai tuần liên tiếp',
  'Thu thập ý kiến phản hồi và phân loại mức độ ưu tiên xử lý',
  'Điều chỉnh cấu hình và biểu mẫu theo góp ý đã được thống nhất',
  'Lập kế hoạch chuyển đổi chính thức vào ngày cuối tuần ít giao dịch',
  'Kiểm kê thực tế toàn bộ kho để chốt số liệu trước khi chuyển đổi',
  'Nhập số liệu chốt vào hệ thống mới và đối chiếu với sổ sách kế toán',
  'Vận hành chính thức với nhân viên hỗ trợ trực tiếp tại chỗ',
  'Theo dõi chênh lệch tồn kho hằng ngày trong tháng đầu tiên',
  'Nghiệm thu từng hạng mục và ký biên bản bàn giao tài liệu',
  'Xuất hoá đơn giá trị còn lại và theo dõi công nợ của khách hàng',
  'Chuyển giao cho bộ phận hỗ trợ sau triển khai kèm lịch bảo trì',
  'Tổng kết dự án và rút kinh nghiệm cho những lần triển khai sau',
  'Gửi phiếu khảo sát mức độ hài lòng đến từng bộ phận đã sử dụng',
  'Lưu trữ toàn bộ hồ sơ dự án vào kho tài liệu dùng chung của công ty',
];
const roles = [{ id: 'kd', name: 'Chuyên viên kinh doanh' }, { id: 'pm', name: 'Trưởng dự án triển khai giải pháp' }, { id: 'kt', name: 'Kỹ sư cấu hình hệ thống' }, { id: 'kh', name: 'Đại diện phía khách hàng' }];
const phases = ['Khảo sát và đề xuất giải pháp tổng thể', 'Chuẩn bị dữ liệu và cấu hình', 'Kiểm thử, tập huấn và chạy thử', 'Chuyển đổi và nghiệm thu'];
const groupOf = (i) => phases[i < 7 ? 0 : i < 13 ? 1 : i < 19 ? 2 : 3];
const steps = names.map((n, i) => step(`b${i}`, n, roles[i % 4].id, groupOf(i)));
const gate = (id, after, name, yes, no, noTo, extra = {}) => ({ id, name, decider: 'kh', stage: groupOf(after), outcomes: [{ label: yes, to: `b${after + 1}` }, { label: no, to: noTo, ...extra }] });
const decisions = [
  gate('q1', 4, 'Khách hàng có chấp thuận phương án và dự toán chi phí đã trình không?', 'Chấp thuận', 'Yêu cầu chỉnh sửa lại phương án', 'b4', { loop: true, limit: 3 }),
  gate('q2', 14, 'Kết quả kiểm thử nội bộ đã đạt tiêu chí chấp nhận chưa?', 'Đạt', 'Chưa đạt', 'b13', { loop: true }),
  gate('q3', 17, 'Người dùng có đồng ý chuyển sang dùng chính thức không?', 'Đồng ý', 'Cần điều chỉnh thêm', 'b16', { loop: true, limit: 2 }),
  gate('q4', 24, 'Hồ sơ nghiệm thu đã đầy đủ chữ ký chưa?', 'Đầy đủ', 'Dừng dự án theo thoả thuận', 'huy'),
];
const after = new Map([[4, 'q1'], [14, 'q2'], [17, 'q3'], [24, 'q4']]);
const connections = [{ from: 's', to: 'b0' }];
names.forEach((_, i) => connections.push({ from: `b${i}`, to: after.get(i) ?? (i === names.length - 1 ? 'xong' : `b${i + 1}`) }));
const stress = { version: 1, lang, title: 'Triển khai hệ thống quản lý kho cho khách hàng doanh nghiệp có nhiều chi nhánh trên toàn quốc', summary: 'Ví dụ thử sức với tên dài.', roles, starts: [{ id: 's', name: 'Khách hàng gửi yêu cầu' }], steps, decisions, ends: [{ id: 'xong', name: 'Dự án hoàn tất' }, { id: 'huy', name: 'Dự án dừng lại theo thoả thuận giữa hai bên' }], connections };

writeFileSync(here + 'good-purchase.json', JSON.stringify(purchase, null, 1));
writeFileSync(here + 'good-long.json', JSON.stringify(stress, null, 1));

// A process with everything a page can show.
const s = (id, name, role, stage, extra = {}) => ({ id, name, role, stage, ...extra });
const hiring = {
  version: 1,
  lang,
  title: 'Tuyển một nhân viên mới',
  summary: 'Từ lúc cần thêm người đến ngày người mới đi làm.',
  roles: [{ id: 'td', name: 'Chuyên viên tuyển dụng' }, { id: 'tp', name: 'Trưởng bộ phận' }, { id: 'ns', name: 'Phòng nhân sự' }],
  stages: [{ name: 'Tìm ứng viên', about: 'Tìm và chọn người để mời phỏng vấn.' }, { name: 'Phỏng vấn', lead: 'tp' }, { name: 'Nhận việc' }],
  starts: [{ id: 'canguoi', name: 'Cần thêm người', description: 'Trưởng bộ phận gửi yêu cầu tuyển.' }],
  steps: [
    s('tin', 'Đăng tin tuyển dụng', 'td', 'Tìm ứng viên', { description: 'Viết mô tả công việc và đăng lên các kênh.', inputs: ['Yêu cầu tuyển người', 'Khung lương'], outputs: ['Tin tuyển dụng'], tools: ['Trang tuyển dụng', 'Trang của công ty'] }),
    s('loc', 'Lọc hồ sơ', 'td', 'Tìm ứng viên', { description: 'Đọc hồ sơ và chọn người phù hợp.', inputs: ['Hồ sơ ứng tuyển'], outputs: ['Danh sách rút gọn'], rules: ['Đủ số năm kinh nghiệm trong yêu cầu'], timeLimit: 'Trong 3 ngày làm việc' }),
    s('goi', 'Gọi điện trao đổi', 'td', 'Tìm ứng viên', { inputs: ['Danh sách rút gọn'], outputs: ['Ghi chú cuộc gọi'], mayAsk: 'Hỏi trưởng bộ phận khi chưa chắc về chuyên môn.' }),
    s('hen', 'Lên lịch phỏng vấn', 'td', 'Phỏng vấn', { outputs: ['Lịch hẹn'], tools: ['Lịch chung'] }),
    s('pv', 'Phỏng vấn ứng viên', 'tp', 'Phỏng vấn', { inputs: ['Hồ sơ', 'Lịch hẹn'], outputs: ['Phiếu đánh giá'] }),
    s('hop', 'Họp đánh giá', 'tp', 'Phỏng vấn', { inputs: ['Phiếu đánh giá'], outputs: ['Ý kiến chung'] }),
    s('moi', 'Gửi thư mời nhận việc', 'ns', 'Nhận việc', { inputs: ['Khung lương'], outputs: ['Thư mời'] }),
    s('ky', 'Ứng viên ký thư mời', undefined, 'Nhận việc', { needsPerson: true, timeLimit: '5 ngày' }),
    s('don', 'Đón người mới', 'ns', 'Nhận việc', { description: 'Chuẩn bị máy tính, tài khoản và người hướng dẫn.' }),
  ],
  decisions: [
    { id: 'tuyen', name: 'Có tuyển người này không?', decider: 'tp', stage: 'Phỏng vấn', description: 'Quyết sau buổi họp đánh giá.', rules: ['Điểm đánh giá trung bình từ 3 trên 5'], outcomes: [{ label: 'Tuyển', to: 'moi' }, { label: 'Cần gặp thêm', to: 'hen', loop: true, limit: 2 }, { label: 'Không tuyển', to: 'thoi' }] },
  ],
  ends: [{ id: 'xong', name: 'Người mới đi làm' }, { id: 'thoi', name: 'Cảm ơn và dừng lại' }],
  connections: [{ from: 'canguoi', to: 'tin' }, { from: 'tin', to: 'loc' }, { from: 'loc', to: 'goi' }, { from: 'goi', to: 'hen' }, { from: 'hen', to: 'pv' }, { from: 'pv', to: 'hop' }, { from: 'hop', to: 'tuyen' }, { from: 'moi', to: 'ky' }, { from: 'ky', to: 'don' }, { from: 'don', to: 'xong' }],
};
writeFileSync(here + 'good-hiring.json', JSON.stringify(hiring, null, 1));

// English, small, with a step inside a stage that goes back.
const library = {
  version: 1,
  lang: 'en',
  title: 'Buying a book a reader asks for',
  roles: [{ id: 'lib', name: 'Librarian' }, { id: 'head', name: 'Head librarian' }],
  starts: [{ id: 'ask', name: 'A reader asks for a book' }],
  steps: [s('check', 'Check the budget', 'lib'), s('order', 'Order the book', 'lib', 'Buying'), s('receive', 'Receive the copy', 'lib', 'Buying'), s('fix', 'Send back a damaged copy', 'lib', 'Buying'), s('cat', 'Catalogue it', 'lib', 'Buying'), s('tell', 'Tell the reader', 'lib'), s('other', 'Suggest another library', 'lib')],
  decisions: [
    { id: 'buy', name: 'Buy the book?', decider: 'head', outcomes: [{ label: 'Yes', to: 'order' }, { label: 'No', to: 'other' }] },
    { id: 'ok', name: 'Is the copy in good shape?', decider: 'lib', stage: 'Buying', outcomes: [{ label: 'Good', to: 'cat' }, { label: 'Damaged', to: 'fix' }] },
  ],
  ends: [{ id: 'done', name: 'The reader has an answer' }],
  connections: [{ from: 'ask', to: 'check' }, { from: 'check', to: 'buy' }, { from: 'order', to: 'receive' }, { from: 'receive', to: 'ok' }, { from: 'fix', to: 'receive', loop: true, limit: 1 }, { from: 'cat', to: 'tell' }, { from: 'tell', to: 'done' }, { from: 'other', to: 'done' }],
};
writeFileSync(here + 'good-english.json', JSON.stringify(library, null, 1));

// Seven tabs: the three of the page and four of its own, one with 3 things and one with 25.
const many = (n, make) => Array.from({ length: n }, (_, i) => make(i));
const stations = ['Bếp nướng', 'Bếp xào', 'Quầy pha chế'];
const tabs = {
  ...hiring,
  tabs: [
    { id: 'kenh', name: 'Kênh đăng tin', question: 'Tin tuyển người đăng ở đâu?', icon: 'place', items: stations.map((_, i) => ({ id: `kenh${i}`, name: ['Trang tuyển dụng', 'Trang của công ty', 'Bảng tin ở sảnh'][i], description: 'Nơi ứng viên thấy tin.', facts: [{ label: 'Chi phí', text: `${i} triệu mỗi tháng` }], links: ['tin'] })) },
    { id: 'mau', name: 'Mẫu biểu và tài liệu', question: 'Cần giấy tờ nào ở từng chỗ?', icon: 'book', items: many(25, (i) => ({ id: `mau${i}`, name: `Mẫu số ${i + 1}: phiếu ghi nhận kết quả của vòng làm việc`, ...(i % 3 ? {} : { description: 'Dùng cho mọi vị trí, lưu cùng hồ sơ ứng viên trong sáu tháng.' }), facts: [{ label: 'Người giữ', text: 'Phòng nhân sự' }], links: [['loc', 'goi', 'tuyen', 'Phỏng vấn', 'ns', 'kenh0'][i % 6]] })) },
    { id: 'rr', name: 'Rủi ro', question: 'Chỗ nào dễ hỏng việc?', icon: 'warning', items: [{ id: 'tre', name: 'Ứng viên đổi ý', links: ['ky', 'Nhận việc'] }, { id: 'it', name: 'Ít hồ sơ', links: ['loc', 'kenh1'] }, { id: 'lich', name: 'Trùng lịch phỏng vấn', links: ['hen', 'tp'] }] },
    { id: 'dc', name: 'Dụng cụ', question: 'Dùng công cụ gì?', icon: 'tool', items: [{ id: 'lc', name: 'Lịch chung', links: ['hen', 'pv'] }] },
  ],
};
// A short label beside a long text, a long word as a label, and a word wider than any card.
tabs.tabs[3].items[0].facts = [
  { label: 'Cleaning', text: 'With disinfectant between one visitor and the next, and again every evening' },
  { label: 'Maintenancecontractnumber', text: 'Held by the office, renewed every January together with the insurance' },
  { label: 'Supercalifragilisticexpialidocious'.repeat(4), text: 'ok' },
];
writeFileSync(here + 'good-tabs.json', JSON.stringify(tabs, null, 1));

// The hard shapes of a drawing. A way out that is written before the way on, with its end written first;
// a stage off the normal path; a side branch two boxes long at the last decision of a stage; a way straight
// back to the box above; and two people who decide together.
const hall = {
  version: 1,
  lang,
  title: 'Cho thuê hội trường',
  roles: [{ id: 'le', name: 'Lễ tân' }, { id: 'ql', name: 'Quản lý nhà văn hoá' }, { id: 'kt', name: 'Kế toán' }, { id: 'kh', name: 'Người thuê' }],
  starts: [{ id: 'hoi', name: 'Có người hỏi thuê hội trường' }],
  steps: [
    s('ghi', 'Ghi nhu cầu', 'le', 'Nhận yêu cầu'),
    s('xem', 'Xem lịch trống', 'le', 'Nhận yêu cầu'),
    s('bao', 'Gửi báo giá', 'le', 'Chốt hợp đồng'),
    s('ky', 'Ký hợp đồng và đặt cọc', ['kh', 'ql'], 'Chốt hợp đồng', { needsPerson: true }),
    s('chuanbi', 'Chuẩn bị phòng', 'le', 'Tổ chức'),
    s('trao', 'Bàn giao hội trường', 'le', 'Tổ chức'),
    s('lap', 'Lập biên bản hư hỏng', 'kt', 'Xử lý hư hỏng'),
    s('thu', 'Thu tiền bồi thường', 'kt', 'Xử lý hư hỏng'),
    s('tra', 'Trả tiền cọc', 'kt'),
  ],
  decisions: [
    { id: 'trong', name: 'Ngày đó còn trống không?', decider: 'le', stage: 'Nhận yêu cầu', outcomes: [{ label: 'Hết chỗ', to: 'tuchoi' }, { label: 'Còn', to: 'bao' }] },
    { id: 'gia', name: 'Người thuê đồng ý giá không?', decider: ['kh', 'ql'], stage: 'Chốt hợp đồng', outcomes: [{ label: 'Đồng ý', to: 'ky' }, { label: 'Xin giảm giá', to: 'giam' }] },
    { id: 'giam', name: 'Có giảm giá được không?', decider: ['ql', 'kt'], stage: 'Chốt hợp đồng', outcomes: [{ label: 'Không', to: 'tuchoi' }, { label: 'Được', to: 'baolai' }] },
    { id: 'hong', name: 'Có hư hỏng không?', decider: ['le', 'kt'], stage: 'Tổ chức', outcomes: [{ label: 'Không', to: 'tra' }, { label: 'Có', to: 'lap' }] },
  ],
  ends: [{ id: 'tuchoi', name: 'Không cho thuê' }, { id: 'xong', name: 'Đã trả cọc, xong việc' }],
  connections: [{ from: 'hoi', to: 'ghi' }, { from: 'ghi', to: 'xem' }, { from: 'xem', to: 'trong' }, { from: 'bao', to: 'gia' }, { from: 'ky', to: 'chuanbi' }, { from: 'chuanbi', to: 'trao' }, { from: 'trao', to: 'hong' }, { from: 'lap', to: 'thu' }, { from: 'thu', to: 'tra' }, { from: 'tra', to: 'xong' }, { from: 'baolai', to: 'gia', loop: true, limit: 2 }],
};
hall.steps.push(s('baolai', 'Sửa lại báo giá', 'le', 'Chốt hợp đồng'));
writeFileSync(here + 'good-hall.json', JSON.stringify(hall, null, 1));

const dog = {
  version: 1,
  lang: 'en',
  title: 'Adopting a dog from the shelter',
  roles: [{ id: 'vol', name: 'Volunteer' }, { id: 'vet', name: 'Shelter vet' }, { id: 'lead', name: 'Shelter lead' }, { id: 'fam', name: 'Adopting family' }],
  starts: [{ id: 'form', name: 'A family sends the adoption form' }],
  steps: [
    s('read', 'Read the form', 'vol', 'Screening'),
    s('visit', 'Visit the home', ['vol', 'lead'], 'Screening'),
    s('meet', 'Meet the dog', 'vol', 'Matching'),
    s('trial', 'Take the dog home for a trial week', 'fam', 'Matching', { needsPerson: true }),
    s('sign', 'Sign the adoption papers', ['fam', 'lead'], 'Handover'),
    s('chip', 'Register the microchip', 'vet', 'Handover'),
    s('back', 'Take the dog back and note why', 'vol', 'Return'),
    s('rest', 'Give the dog a quiet week', 'vet', 'Return'),
  ],
  decisions: [
    { id: 'ok', name: 'Is the home suitable?', decider: ['vol', 'lead'], stage: 'Screening', outcomes: [{ label: 'No', to: 'no' }, { label: 'Fix first', to: 'visit2' }, { label: 'Yes', to: 'meet' }] },
    { id: 'well', name: 'Did the trial week go well?', decider: ['fam', 'vet'], stage: 'Matching', outcomes: [{ label: 'Yes', to: 'sign' }, { label: 'No', to: 'back' }] },
  ],
  ends: [{ id: 'no', name: 'The family is told no' }, { id: 'home', name: 'The dog has a home' }, { id: 'again', name: 'The dog waits for another family' }],
  connections: [{ from: 'form', to: 'read' }, { from: 'read', to: 'visit' }, { from: 'visit', to: 'ok' }, { from: 'visit2', to: 'visit', loop: true, limit: 2 }, { from: 'meet', to: 'trial' }, { from: 'trial', to: 'well' }, { from: 'sign', to: 'chip' }, { from: 'chip', to: 'home' }, { from: 'back', to: 'rest' }, { from: 'rest', to: 'again' }],
};
dog.steps.push(s('visit2', 'Tell the family what to change', 'vol', 'Screening'));
// A side step under its decision, with words on the way back up to it.
dog.steps.push(s('askvet', 'Ask the vet to look at the trial notes again', undefined, 'Matching'));
dog.decisions[1].outcomes.push({ label: 'Not sure yet', to: 'askvet' });
dog.connections.push({ from: 'askvet', to: 'well', label: 'Look again', loop: true, limit: 2 });
writeFileSync(here + 'good-adoption.json', JSON.stringify(dog, null, 1));

// Ways that start together. Roles of all three kinds.
const box = (id, name, role, more = {}) => ({ id, name, role, ...more });
const upload = {
  version: 1,
  lang: 'en',
  title: 'A photo is uploaded',
  roles: [{ id: 'user', name: 'Member' }, { id: 'app', name: 'Photo app', kind: 'service' }, { id: 'resize', name: 'Resize service', kind: 'service' }, { id: 'check', name: 'Content checker', kind: 'agent' }, { id: 'mod', name: 'Moderator' }],
  starts: [{ id: 'go', name: 'A member uploads a photo' }],
  steps: [
    box('save', 'Save the original', 'app'),
    box('small', 'Make small versions', 'resize', { tools: ['Image queue'] }),
    box('scan', 'Look for forbidden content', 'check'),
    box('tag', 'Suggest tags', 'check'),
    box('show', 'Show it in the album', 'app', { waitsForAll: true }),
    box('note', 'Tell the member', 'app'),
  ],
  decisions: [
    { id: 'bad', name: 'Is it allowed?', decider: 'check', outcomes: [{ label: 'Yes', to: 'tag' }, { label: 'Unsure', to: 'look' }] },
    { id: 'look', name: 'Is it really allowed?', decider: 'mod', outcomes: [{ label: 'Yes', to: 'tag' }, { label: 'No', to: 'refused' }] },
    { id: 'ok', name: 'All sizes made?', decider: 'resize', outcomes: [{ label: 'Yes', to: 'show' }, { label: 'Try again', to: 'small', loop: true, limit: 3 }] },
  ],
  ends: [{ id: 'done', name: 'The photo is visible' }, { id: 'refused', name: 'The photo is refused' }],
  connections: [{ from: 'go', to: 'save' }, { from: 'save', to: ['small', 'scan'] }, { from: 'small', to: 'ok' }, { from: 'scan', to: 'bad' }, { from: 'tag', to: 'show' }, { from: 'show', to: 'note' }, { from: 'note', to: 'done' }],
};
writeFileSync(here + 'good-together.json', JSON.stringify(upload, null, 1));

// People only, in Vietnamese, inside stages, with an end that waits for all; then four ways that never meet.
const contract = {
  version: 1,
  lang: 'vi',
  title: 'Duyệt hợp đồng',
  roles: [{ id: 'kd', name: 'Kinh doanh' }, { id: 'tc', name: 'Phòng tài chính' }, { id: 'ls', name: 'Luật sư' }],
  starts: [{ id: 's', name: 'Có hợp đồng mới' }],
  steps: [box('soan', 'Soạn hợp đồng', 'kd', { stage: 'Chuẩn bị' }), box('gui', 'Gửi đi kiểm tra', 'kd', { stage: 'Chuẩn bị' }), box('tc1', 'Kiểm tra số tiền', 'tc', { stage: 'Kiểm tra' }), box('ls1', 'Kiểm tra điều khoản', 'ls', { stage: 'Kiểm tra' }), box('ky', 'Ký hợp đồng', 'kd', { stage: 'Ký', needsPerson: true }), box('luu', 'Lưu hồ sơ', 'kd', { stage: 'Ký' })],
  decisions: [{ id: 'd', name: 'Số tiền có ổn không?', decider: 'tc', stage: 'Kiểm tra', outcomes: [{ label: 'Ổn', to: 'ky' }, { label: 'Không', to: 'huy' }] }],
  ends: [{ id: 'xong', name: 'Đã ký' }, { id: 'huy', name: 'Dừng hợp đồng' }],
  connections: [{ from: 's', to: 'soan' }, { from: 'soan', to: 'gui' }, { from: 'gui', to: ['tc1', 'ls1'] }, { from: 'tc1', to: 'd' }, { from: 'ls1', to: 'ky' }, { from: 'ky', to: 'luu' }, { from: 'luu', to: 'xong' }],
};
contract.steps.find((x) => x.id === 'ky').waitsForAll = true;
writeFileSync(here + 'good-together-stages.json', JSON.stringify(contract, null, 1));

const four = {
  version: 1,
  lang: 'en',
  title: 'A new member joins',
  roles: [{ id: 'a', name: 'Sign-up service', kind: 'service' }, { id: 'b', name: 'Mail service', kind: 'service' }, { id: 'c', name: 'Welcome agent', kind: 'agent' }],
  starts: [{ id: 's', name: 'Someone signs up' }],
  steps: [box('acc', 'Create the account', 'a'), box('mail', 'Send the welcome mail', 'b'), box('log', 'Write it in the record', 'a'), box('tips', 'Pick first tips', 'c'), box('stats', 'Count the new member', 'a'), box('send', 'Send the tips', 'b')],
  ends: [{ id: 'e1', name: 'The mail is sent' }, { id: 'e2', name: 'The record is kept' }, { id: 'e3', name: 'The tips are sent' }, { id: 'e4', name: 'The count is up to date' }],
  connections: [{ from: 's', to: 'acc' }, { from: 'acc', to: ['mail', 'log', 'tips', 'stats'] }, { from: 'mail', to: 'e1' }, { from: 'log', to: 'e2' }, { from: 'tips', to: 'send' }, { from: 'send', to: 'e3' }, { from: 'stats', to: 'e4' }],
};
writeFileSync(here + 'good-together-apart.json', JSON.stringify(four, null, 1));

// Three ways, one of them with ways of its own inside, then work that goes on and a way back to the start of it all.
const nested = {
  version: 1,
  lang: 'en',
  title: 'Preparing the yearly fair',
  roles: [{ id: 'org', name: 'Organiser' }, { id: 'team', name: 'Volunteers' }],
  starts: [{ id: 's', name: 'The date is set' }],
  steps: [box('plan', 'Draw up the plan', 'org'), box('hall', 'Book the hall', 'org'), box('call', 'Call for stalls', 'team'), box('food', 'Order the food', 'team'), box('seat', 'Borrow the seats', 'team'), box('map', 'Draw the stall map', 'team', { waitsForAll: true }), box('ads', 'Put up posters', 'team'), box('brief', 'Brief everyone', 'org', { waitsForAll: true })],
  decisions: [{ id: 'd', name: 'Is everything ready?', decider: 'org', outcomes: [{ label: 'Yes', to: 'open' }, { label: 'No', to: 'plan', loop: true }] }],
  ends: [{ id: 'open', name: 'The fair opens' }],
  connections: [{ from: 's', to: 'plan' }, { from: 'plan', to: ['hall', 'call', 'ads'] }, { from: 'hall', to: ['food', 'seat'] }, { from: 'food', to: 'map' }, { from: 'seat', to: 'map' }, { from: 'map', to: 'brief' }, { from: 'call', to: 'brief' }, { from: 'ads', to: 'brief' }, { from: 'brief', to: 'd' }],
};
writeFileSync(here + 'good-together-nested.json', JSON.stringify(nested, null, 1));
