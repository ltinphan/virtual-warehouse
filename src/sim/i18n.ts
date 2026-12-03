export type Lang = 'en' | 'vi';

export interface Copy {
  title: string;
  subtitle: string;
  kpiPicksHr: string;
  kpiActiveOrders: string;
  kpiDensity: string;
  kpiFleet: string;
  peakWave: string;
  peakWaveActive: string;
  hint: string;
  labelBtn: string;
  videoGuide: string;
  stopTour: string;
  zonesLabel: string;
  minimapTitle: string;
  minimapHide: string;
  minimapShow: string;
  followRobot: string;
  followingRobot: string;
  closePanel: string;
  // Panel labels
  status: string;
  model: string;
  currentTask: string;
  phase: string;
  liftHeight: string;
  bufferLoad: string;
  battery: string;
  speed: string;
  zoneRoute: string;
  uptime: string;
  capacity: string;
  fill: string;
  storedUnits: string;
  levels: string;
  length: string;
  throughput: string;
  queue: string;
  processed: string;
  baseRate: string;
  simAssetBadge: string;
  panelLiveNote: string;
  // Status values
  statusWorking: string;
  statusCharging: string;
  statusToCharger: string;
  statusReturning: string;
  statusRunning: string;
  statusWaveBoost: string;
  // Presets
  presets: Record<string, string>;
}

export const COPY: Record<Lang, Copy> = {
  en: {
    title: 'Virtual Warehouse',
    subtitle: '6 Telescopic ACRs · 4 Shuttle AMRs · 2 Autonomous Forklifts · 4 ASRS Zones',
    kpiPicksHr: 'Picks / hr',
    kpiActiveOrders: 'Active orders',
    kpiDensity: 'Storage density',
    kpiFleet: 'Active fleet',
    peakWave: 'Peak Wave',
    peakWaveActive: 'Wave Active',
    hint: 'Drag to orbit · Scroll to zoom · Right-drag to pan · Click any robot, rack, station or minimap dot',
    labelBtn: 'Label',
    videoGuide: 'Video Guide',
    stopTour: 'Stop tour',
    zonesLabel: 'Zones:',
    minimapTitle: 'Live ESS Map',
    minimapHide: 'Hide map',
    minimapShow: 'Live Map',
    followRobot: 'Follow camera',
    followingRobot: 'Following · Stop',
    closePanel: 'Close panel',
    status: 'Status',
    model: 'Specification',
    currentTask: 'Current mission',
    phase: 'Actuator state',
    liftHeight: 'Mast / fork height',
    bufferLoad: 'Carried load',
    battery: 'Battery',
    speed: 'Travel speed',
    zoneRoute: 'Assigned zone',
    uptime: 'Session uptime',
    capacity: 'Slot capacity',
    fill: 'Occupancy',
    storedUnits: 'Stored SKUs',
    levels: 'Shelf levels',
    length: 'Row length',
    throughput: 'Throughput',
    queue: 'Order queue',
    processed: 'Processed',
    baseRate: 'Nominal rate',
    simAssetBadge: '3D Asset Source',
    panelLiveNote: 'Telemetry values update live from the discrete event simulation.',
    statusWorking: 'Operating',
    statusCharging: 'Charging',
    statusToCharger: 'To charger',
    statusReturning: 'Returning',
    statusRunning: 'Running',
    statusWaveBoost: 'Peak Wave',
    presets: {
      Overview: 'Overview',
      Front: 'Front',
      Left: 'Left',
      Right: 'Right',
      Back: 'Back',
    },
  },
  vi: {
    title: 'Kho Tự Động 3D',
    subtitle: '6 Robot ACR 8m · 4 AMR trung chuyển · 2 Xe nâng tự hành · 4 Phân khu',
    kpiPicksHr: 'Lượt gắp / giờ',
    kpiActiveOrders: 'Đơn đang xử lý',
    kpiDensity: 'Mật độ lưu trữ',
    kpiFleet: 'Đội hình hoạt động',
    peakWave: 'Tạo đợt cao điểm',
    peakWaveActive: 'Đang chạy cao điểm',
    hint: 'Kéo để xoay · Cuộn để thu phóng · Chuột phải để trượt · Bấm vào robot, kệ, trạm hoặc điểm trên bản đồ',
    labelBtn: 'Nhãn 3D',
    videoGuide: 'Tour tự động',
    stopTour: 'Dừng tour',
    zonesLabel: 'Phân khu:',
    minimapTitle: 'Bản đồ điều phối ESS',
    minimapHide: 'Thu gọn',
    minimapShow: 'Bản đồ ESS',
    followRobot: 'Camera đi theo',
    followingRobot: 'Đang theo dõi · Dừng',
    closePanel: 'Đóng bảng',
    status: 'Trạng thái',
    model: 'Cấu hình thiết bị',
    currentTask: 'Nhiệm vụ hiện tại',
    phase: 'Trạng thái cơ cấu',
    liftHeight: 'Độ cao cụm nâng',
    bufferLoad: 'Tải đang mang',
    battery: 'Dung lượng pin',
    speed: 'Tốc độ di chuyển',
    zoneRoute: 'Khu vực hoạt động',
    uptime: 'Thời gian chạy',
    capacity: 'Sức chứa khay',
    fill: 'Tỷ lệ lấp đầy',
    storedUnits: 'Tổng đơn vị hàng',
    levels: 'Số tầng kệ',
    length: 'Chiều dài dãy',
    throughput: 'Thông lượng',
    queue: 'Hàng đợi tại trạm',
    processed: 'Đã xử lý',
    baseRate: 'Công suất chuẩn',
    simAssetBadge: 'Nguồn mô hình 3D',
    panelLiveNote: 'Số liệu cập nhật trực tiếp theo thời gian thực từ bộ mô phỏng WES/ESS.',
    statusWorking: 'Đang vận hành',
    statusCharging: 'Đang sạc',
    statusToCharger: 'Đi sạc pin',
    statusReturning: 'Quay lại tuyến',
    statusRunning: 'Đang chạy',
    statusWaveBoost: 'Cao điểm',
    presets: {
      Overview: 'Toàn cảnh',
      Front: 'Mặt trước',
      Left: 'Bên trái',
      Right: 'Bên phải',
      Back: 'Mặt sau',
    },
  },
};
