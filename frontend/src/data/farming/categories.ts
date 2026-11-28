import type { CropCategory, IssueCategory } from '../../features/farming/types'

export const CROP_CATEGORIES: CropCategory[] = [
  {
    key: 'fruit',
    name: 'Cây ăn trái',
    slug: 'cay-an-trai',
    description: 'Các loại cây ăn quả nhiệt đới chủ lực tại Nam Bộ như xoài, sầu riêng, cam, bưởi.',
    iconName: 'Apple',
    displayOrder: 1,
  },
  {
    key: 'vegetable',
    name: 'Rau màu',
    slug: 'rau-mau',
    description: 'Các loại rau ăn lá, rau ăn quả và rau củ canh tác thương phẩm.',
    iconName: 'Carrot',
    displayOrder: 2,
  },
  {
    key: 'food_crop',
    name: 'Cây lương thực',
    slug: 'cay-luong-thuc',
    description: 'Cây trồng cung cấp tinh bột chủ đạo như lúa nước, bắp/ngô, khoai lang.',
    iconName: 'Wheat',
    displayOrder: 3,
  },
  {
    key: 'industrial',
    name: 'Cây công nghiệp',
    slug: 'cay-cong-nghiep',
    description: 'Cây công nghiệp ngắn ngày và dài ngày như dừa, mía, hồ tiêu, cà phê.',
    iconName: 'Trees',
    displayOrder: 4,
  },
  {
    key: 'legume',
    name: 'Cây họ đậu',
    slug: 'cay-ho-dau',
    description: 'Các loại đậu đỗ luân canh, cải tạo độ màu mỡ của đất.',
    iconName: 'Sprout',
    displayOrder: 5,
  },
  {
    key: 'flower_ornamental',
    name: 'Hoa và cây cảnh',
    slug: 'hoa-va-cay-canh',
    description: 'Hoa kiểng, cây cảnh phục vụ thị trường đô thị và lễ tết.',
    iconName: 'Flower2',
    displayOrder: 6,
  },
]

export const ISSUE_CATEGORIES: IssueCategory[] = [
  {
    key: 'pest',
    name: 'Sâu hại',
    slug: 'sau-hai',
    description: 'Côn trùng, nhện, ấu trùng chích hút, ăn lá hoặc đục thân quả.',
  },
  {
    key: 'disease',
    name: 'Bệnh hại',
    slug: 'benh-hai',
    description: 'Bệnh do nấm, vi khuẩn hoặc virus làm thối, đốm, héo rũ cây.',
  },
  {
    key: 'soil_root',
    name: 'Đất & rễ',
    slug: 'dat-va-re',
    description: 'Nghẹt rễ, đất chua phèn, thoái hóa cấu trúc đất hoặc thiếu vi sinh vật có ích.',
  },
  {
    key: 'water',
    name: 'Nước tưới',
    slug: 'nuoc-tuoi',
    description: 'Ngập úng, khô hạn, nhiễm mặn nguồn nước kênh rạch.',
  },
  {
    key: 'nutrition',
    name: 'Dinh dưỡng',
    slug: 'dinh-duong',
    description: 'Mất cân đối đa-trung-vi lượng, ngộ độc phân bón.',
  },
  {
    key: 'growth',
    name: 'Rối loạn sinh trưởng',
    slug: 'roi-loan-sinh-truong',
    description: 'Chậm ra đọt, rụng hoa sinh lý, nghẹn bông, nứt quả non.',
  },
  {
    key: 'weather',
    name: 'Thời tiết & môi trường',
    slug: 'thoi-tiet-moi-truong',
    description: 'Nắng cháy, mưa trái mùa, sương mù kết hợp độ ẩm cao.',
  },
  {
    key: 'harvest_storage',
    name: 'Thu hoạch & bảo quản',
    slug: 'thu-hoach-bao-quan',
    description: 'Kỹ thuật thu hái, bao gói, tổn thất sau thu hoạch.',
  },
]

