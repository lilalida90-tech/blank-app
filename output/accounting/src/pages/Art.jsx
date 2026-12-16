// ภาพประกอบลายเส้นพิมพ์เขียว (วาดด้วย SVG ไม่ต้องโหลดรูปจากภายนอก)
export function Blueprint({ className = "" }) {
  const grid = [];
  for (let x = 0; x <= 800; x += 40) grid.push(<line key={"x" + x} x1={x} y1="0" x2={x} y2="500" />);
  for (let y = 0; y <= 500; y += 40) grid.push(<line key={"y" + y} x1="0" y1={y} x2="800" y2={y} />);
  return (
    <svg className={`blueprint ${className}`} viewBox="0 0 800 500" preserveAspectRatio="xMidYMid slice" role="img" aria-label="ภาพประกอบแบบอาคาร">
      <defs>
        <linearGradient id="bp-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#2f7fb5" /><stop offset="1" stopColor="#7fc0e3" /></linearGradient>
        <linearGradient id="bp-fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".0" /><stop offset="1" stopColor="#fff" stopOpacity=".28" /></linearGradient>
      </defs>
      <rect width="800" height="500" fill="url(#bp-sky)" />
      <g stroke="#fff" strokeOpacity=".12" strokeWidth="1">{grid}</g>
      <g fill="none" stroke="#fff" strokeWidth="2" strokeLinejoin="round" strokeOpacity=".9">
        {/* อาคารสูง */}
        <path d="M120 430V190h120v240" /><path d="M120 190l60-40 60 40" />
        {[220, 260, 300, 340, 380].map((y) => <g key={y}><rect x="138" y={y} width="22" height="20" /><rect x="170" y={y} width="22" height="20" /><rect x="202" y={y} width="22" height="20" /></g>)}
        {/* บ้าน */}
        <path d="M300 430V320l70-55 70 55v110" /><rect x="350" y="370" width="40" height="60" /><rect x="318" y="335" width="30" height="26" /><rect x="392" y="335" width="30" height="26" />
        {/* อาคารกว้าง */}
        <path d="M480 430V250h170v180" />{[275, 315, 355].map((y) => <path key={y} d={`M495 ${y}h140`} />)}<path d="M540 430v-50h50v50" />
        {/* เครน */}
        <path d="M700 430V110M686 430V110M686 110h120M700 150l14-40M686 170l14-20M686 230l14-20M686 290l14-20M686 350l14-20M686 410l14-20" />
        <path d="M640 110h46M760 110v60" /><rect x="748" y="170" width="24" height="18" />
        {/* พื้นและเส้นบอกระยะ */}
        <path d="M60 430h720" />
        <path d="M120 460h120M120 452v16M240 452v16" strokeOpacity=".7" />
        <path d="M300 460h140M300 452v16M440 452v16" strokeOpacity=".7" />
      </g>
      <g fill="#fff" fillOpacity=".85" fontSize="13" fontFamily="Prompt, sans-serif">
        <text x="158" y="485">12.00 ม.</text><text x="345" y="485">14.00 ม.</text>
      </g>
      <circle cx="610" cy="90" r="34" fill="none" stroke="#fff" strokeOpacity=".5" strokeDasharray="4 6" />
      <rect width="800" height="500" fill="url(#bp-fade)" />
    </svg>
  );
}
