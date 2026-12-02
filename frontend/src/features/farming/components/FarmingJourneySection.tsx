import {
  BookOpen,
  ChevronRight,
  ClipboardList,
  Compass,
  FileCheck,
  Search,
  Sprout,
} from 'lucide-react'

export function FarmingJourneySection() {
  const steps = [
    {
      stepNumber: '01',
      title: 'Chọn nhóm cây trồng',
      description:
        'Xác định loại cây từ 6 nhóm chủ lực: Cây ăn trái, Lương thực, Rau màu, Công nghiệp, Họ đậu hoặc Hoa kiểng.',
      statusLabel: 'Đã sẵn sàng',
      statusType: 'ready' as const,
      icon: Sprout,
    },
    {
      stepNumber: '02',
      title: 'Tra cứu hồ sơ sinh trưởng',
      description:
        'Xem yêu cầu đất, độ pH, nhu cầu nước và chu kỳ mùa vụ đặc thù tại các tiểu vùng sinh thái Nam Bộ.',
      statusLabel: 'Đang biên soạn',
      statusType: 'in_progress' as const,
      icon: BookOpen,
    },
    {
      stepNumber: '03',
      title: 'Nhận diện & phòng ngừa',
      description:
        'Đối chiếu triệu chứng bất thường trên cây để nắm rõ nguyên nhân và áp dụng các biện pháp sinh học an toàn.',
      statusLabel: 'Đang đối chiếu',
      statusType: 'in_progress' as const,
      icon: Search,
    },
    {
      stepNumber: '04',
      title: 'Đối chiếu nguồn thực tế',
      description:
        'Kiểm tra tài liệu tham khảo và cân nhắc điều kiện thực tế tại vườn trước khi thực hiện ngoài đồng.',
      statusLabel: 'Trích dẫn rõ ràng',
      statusType: 'ready' as const,
      icon: FileCheck,
    },
  ]

  return (
    <section
      id="farming-journey"
      aria-labelledby="journey-heading"
      className="space-y-5 scroll-mt-24 sm:scroll-mt-28"
    >
      {/* Section Header */}
      <div className="space-y-1.5">
        <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#087F5B]">
          <ClipboardList className="w-3.5 h-3.5 text-[#087F5B]" aria-hidden="true" />
          <span>Hành trình đồng hành</span>
        </div>
        <h2
          id="journey-heading"
          className="font-heading font-extrabold text-xl sm:text-2xl text-stone-900 tracking-tight"
        >
          Hành trình hỗ trợ nhà nông trên MEKAGREEN
        </h2>
        <p className="text-xs sm:text-sm text-stone-600 leading-relaxed max-w-2xl">
          Quy trình 4 bước đơn giản giúp bà con dễ dàng tìm kiếm thông tin và ứng dụng kỹ thuật phù hợp.
        </p>
      </div>

      {/* 4 Steps Flow Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {steps.map((item, index) => {
          const IconComp = item.icon
          const isReady = item.statusType === 'ready'

          return (
            <div
              key={item.stepNumber}
              className="bg-white rounded-2xl border border-stone-200/90 p-5 shadow-xs flex flex-col justify-between space-y-3 relative"
            >
              <div className="space-y-2.5">
                {/* Step Top Row */}
                <div className="flex items-center justify-between">
                  <span className="font-heading font-extrabold text-xl text-[#087F5B]">
                    {item.stepNumber}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium ${
                      isReady
                        ? 'text-emerald-800 bg-emerald-50 border border-emerald-200'
                        : 'text-amber-800 bg-amber-50 border border-amber-200/80'
                    }`}
                  >
                    <span>{item.statusLabel}</span>
                  </span>
                </div>

                <div className="w-9 h-9 rounded-xl bg-emerald-50 text-[#087F5B] border border-emerald-100 flex items-center justify-center">
                  <IconComp className="w-4.5 h-4.5" aria-hidden="true" />
                </div>

                {/* Step Title & Description */}
                <div className="space-y-1">
                  <h3 className="font-heading font-bold text-sm sm:text-base text-stone-900 leading-snug">
                    {item.title}
                  </h3>
                  <p className="text-xs text-stone-600 leading-relaxed">
                    {item.description}
                  </p>
                </div>
              </div>

              {/* Progress Connector */}
              <div className="pt-2 border-t border-stone-100 text-[11px] text-stone-500 flex items-center justify-between">
                <span>Bước {index + 1} / 4</span>
                {index < 3 && (
                  <ChevronRight className="w-3.5 h-3.5 text-stone-400 hidden lg:block" aria-hidden="true" />
                )}
              </div>
            </div>
          )
        })}
      </div>

      {/* Official Product Scope Notice */}
      <div className="bg-stone-50 rounded-2xl border border-stone-200/80 p-4 sm:p-5 text-xs text-stone-600 leading-relaxed space-y-1.5">
        <div className="flex items-center gap-2 font-semibold text-stone-800 text-xs">
          <Compass className="w-4 h-4 text-[#087F5B] shrink-0" aria-hidden="true" />
          <span>Định hướng hệ sinh thái MEKAGREEN</span>
        </div>
        <p>
          Phân hệ <strong>Giải pháp canh tác</strong> là nguồn tra cứu kỹ thuật cây trồng trên nền tảng MEKAGREEN, kết nối cùng <strong>Meka AI</strong> (trợ lý tham khảo), <strong>Bản đồ nông nghiệp</strong> và <strong>Hỗ trợ đầu ra</strong> phục vụ nhà nông và đối tác nông nghiệp Nam Bộ.
        </p>
      </div>
    </section>
  )
}

export default FarmingJourneySection
