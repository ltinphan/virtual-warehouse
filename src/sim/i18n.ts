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
  labelBtn: string;
  videoGuide: string;
  stopTour: string;
  minimapTitle: string;
  minimapHide: string;
  minimapShow: string;
  followRobot: string;
  followingRobot: string;
  closePanel: string;
  status: string;
  currentTask: string;
  phase: string;
  liftHeight: string;
  bufferLoad: string;
  battery: string;
  shuttleBatteryNote: string;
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
  completedOrders: string;
  baseRate: string;
  simAssetBadge: string;
  panelLiveNote: string;
  statusWorking: string;
  statusCharging: string;
  statusToCharger: string;
  statusReturning: string;
  statusRunning: string;
  statusWaveBoost: string;
  presets: Record<string, string>;
}

export const COPY: Record<Lang, Copy> = {
  en: {
    title: 'Virtual Warehouse',
    subtitle: '1:1 ASRS Digital Twin · 6 ACRs (9.6 m) · 4 Latent AMRs · 2 Forklift AGVs · 2 Four-Way Shuttles',
    kpiPicksHr: 'Picks / hr',
    kpiActiveOrders: 'Active orders',
    kpiDensity: 'Storage capacity',
    kpiFleet: 'Active fleet',
    peakWave: 'Peak Wave',
    peakWaveActive: 'Wave Active',
    labelBtn: 'Label',
    videoGuide: 'Video Guide',
    stopTour: 'Stop tour',
    minimapTitle: 'Live ESS Map',
    minimapHide: 'Hide map',
    minimapShow: 'Live Map',
    followRobot: 'Follow camera',
    followingRobot: 'Following · Stop',
    closePanel: 'Close panel',
    status: 'Status',
    currentTask: 'Current mission',
    phase: 'Actuator state',
    liftHeight: 'Mast / fork height',
    bufferLoad: 'Carried load',
    battery: 'Battery',
    shuttleBatteryNote: 'Display-only — resets when low instead of charging.',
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
    processed: 'Station totes',
    completedOrders: 'Fleet batches',
    baseRate: 'Nominal rate',
    simAssetBadge: '3D Asset Pipeline',
    panelLiveNote: 'Simulated telemetry derived from the discrete event simulation.',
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
    subtitle: 'Bản sao 1:1 ASRS · 6 ACR 9,6m · 4 AMR chui gầm · 2 Xe nâng AGV · 2 Shuttle 4 hướng',
    kpiPicksHr: 'Lượt gắp / giờ',
    kpiActiveOrders: 'Đơn đang xử lý',
    kpiDensity: 'Quy mô ô kệ',
    kpiFleet: 'Đội hình hoạt động',
    peakWave: 'Tạo đợt cao điểm',
    peakWaveActive: 'Đang chạy cao điểm',
    labelBtn: 'Nhãn 3D',
    videoGuide: 'Tour tự động',
    stopTour: 'Dừng tour',
    minimapTitle: 'Bản đồ điều phối ESS',
    minimapHide: 'Thu gọn',
    minimapShow: 'Bản đồ ESS',
    followRobot: 'Camera đi theo',
    followingRobot: 'Đang theo dõi · Dừng',
    closePanel: 'Đóng bảng',
    status: 'Trạng thái',
    currentTask: 'Nhiệm vụ hiện tại',
    phase: 'Trạng thái cơ cấu',
    liftHeight: 'Độ cao cụm nâng',
    bufferLoad: 'Tải đang mang',
    battery: 'Dung lượng pin',
    shuttleBatteryNote: 'Chỉ mang tính hiển thị — khi yếu sẽ tự đặt lại thay vì sạc.',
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
    processed: 'Thùng qua trạm',
    completedOrders: 'Lô đã bàn giao',
    baseRate: 'Công suất chuẩn',
    simAssetBadge: 'Chuỗi mô hình 3D',
    panelLiveNote: 'Số liệu mô phỏng suy trực tiếp từ bộ điều phối sự kiện rời rạc WES/ESS.',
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
