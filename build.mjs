import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const source = fs.readFileSync(path.join(ROOT, 'content.md'), 'utf8').replace(/\r\n/g, '\n').trim();
const lines = source.split('\n');

const siteTitle = 'why的wiki';
let pageTitle = 'MAGI-2 Preview 实践笔记';
let intro = '';
const sections = [];
let current = null;

for (const line of lines) {
  const h1 = line.match(/^#\s+(.*)$/);
  const h2 = line.match(/^##\s+(.*)$/);
  const quote = line.match(/^>\s?(.*)$/);
  if (h1) {
    pageTitle = h1[1].trim();
  } else if (h2) {
    current = { heading: h2[1].trim(), lines: [] };
    sections.push(current);
  } else if (quote) {
    intro += `${quote[1].trim()} `;
  } else if (current) {
    current.lines.push(line);
  }
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function inline(s) {
  let t = esc(s);
  const codes = [];
  t = t.replace(/`([^`]+)`/g, (_, c) => {
    codes.push(c);
    return `\u0000${codes.length - 1}\u0000`;
  });
  t = t.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  t = t.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
  t = t.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
  t = t.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${codes[Number(i)]}</code>`);
  return t;
}

function renderBody(bodyLines) {
  const paragraphs = [];
  let buf = [];
  const flush = () => {
    if (buf.length) {
      paragraphs.push(`<p>${buf.map(inline).join(' ')}</p>`);
      buf = [];
    }
  };
  for (const line of bodyLines) {
    if (!line.trim()) flush();
    else buf.push(line.trim());
  }
  flush();
  return paragraphs.join('\n');
}

const sectionData = sections.map((s, idx) => {
  const numberMatch = s.heading.match(/^(\d+)\s+(.*)$/);
  const num = numberMatch ? numberMatch[1] : '★';
  const label = numberMatch ? numberMatch[2] : s.heading;
  const id = `sec-${idx + 1}`;
  const html = renderBody(s.lines);
  const plain = s.lines.join(' ').replace(/[`*_]/g, '').replace(/\s+/g, ' ').trim();
  return { id, heading: s.heading, num, label, html, plain, isSummary: idx === 0 };
});

const metaParts = intro.trim().split(/\s*·\s*/);
const dateRange = metaParts[0] || '2026-12-21 ～ 2026-12-22';
const heroChips = metaParts.slice(1).map((part) => `<span>${esc(part)}</span>`).join('\n        ');

const sectionMeta = {
  '01': 'GOAL & MODEL',
  '02': 'WEIGHTS',
  '03': 'CONTAINER ENV',
  '04': 'FOX BASELINE',
  '05': 'EXPERIMENTS',
  '06': 'PROFILING',
  '07': 'HOTSPOTS & BALANCE',
  '08': 'DELIVERABLES & SCOPE'
};

const tocLinks = sectionData
  .map((s) => `<a href="#${s.id}" data-target="${s.id}"><span class="toc-num">${esc(s.num)}</span><span>${esc(s.label)}</span></a>`)
  .join('\n          ');

// ---------------------------------------------------------------------------
// Data figures: every value below comes from content.md so the visuals stay
// an exact reading aid for the report, not a separate or inflated claim.
// ---------------------------------------------------------------------------
const stepRuns = [
  { label: '10 步', sec: 41.30 },
  { label: '25 步', sec: 64.68 },
  { label: '50 步', sec: 107.06 },
  { label: '100 步', sec: 227.68, baseline: true }
];
const maxStepSec = Math.max(...stepRuns.map((r) => r.sec));
const stepRows = stepRuns
  .map((r) => `<div class="step-row${r.baseline ? ' is-baseline' : ''}">
          <div class="step-label">${r.label}${r.baseline ? '<small>官方基线</small>' : ''}</div>
          <div class="step-track"><div class="step-fill" style="width:${((r.sec / maxStepSec) * 100).toFixed(2)}%"></div></div>
          <div class="step-value">${r.sec.toFixed(2)}<small>s</small></div>
        </div>`)
  .join('\n        ');
const stepAria = `采样步数与推理耗时条形图：${stepRuns.map((r) => `${r.label} ${r.sec.toFixed(2)} 秒`).join('；')}。`;

const stepFigure = `<figure class="figure" aria-labelledby="fig-steps-title">
      <figcaption class="figure-head"><span class="figure-no">FIG. 01</span><span class="figure-title" id="fig-steps-title">步数越多，推理耗时越长</span><span class="figure-unit">耗时 / 秒</span></figcaption>
      <div class="steps-chart" role="img" aria-label="${stepAria}">
        ${stepRows}
      </div>
      <div class="figure-note"><b>读图：</b>同一简单英文提示下，10、25、50 步为探索性实验，100 步是官方基线首次请求。改变步数会影响耗时，也会改变采样轨迹、构图与动作；低步数不在官方 NPU 验证范围内。</div>
    </figure>`;

const profileFigure = `<figure class="figure figure-terminal" aria-labelledby="fig-profile-title">
      <figcaption class="figure-head"><span class="figure-no">FIG. 02</span><span class="figure-title" id="fig-profile-title">一次 Profile：从采样到归档</span><span class="figure-unit">采集 → 解析 → 归档</span></figcaption>
      <div class="profile-flow">
        <div class="flow-node"><div class="flow-step">01 · START</div><code>/start_profile</code><small>开启 NPU / CPU 时间线采集</small></div>
        <div class="flow-node"><div class="flow-step">02 · RUN</div><b>100 步狐狸推理</b><small>相同配置 · seed 42 · HTTP 200</small></div>
        <div class="flow-node"><div class="flow-step">03 · STOP</div><code>/stop_profile</code><small>停止采集 · 下载结果</small></div>
        <div class="flow-node"><div class="flow-step">04 · PARSE</div><code>profiler.analyse()</code><small>离线解析 4 个 rank</small></div>
        <div class="flow-node"><div class="flow-step">05 · ARCHIVE</div><code>tar.gz</code><small>magi2_profile_parsed.tar.gz</small></div>
      </div>
      <div class="storage-strip" role="img" aria-label="Profile 数据体量：原始采样约 12 GB，四个 rank 离线解析后约 30 GB，可读结果压缩包约 7.89 GiB、8,469,238,398 字节。">
        <div class="storage-item"><span>原始采样</span><b>≈12 <small>GB</small></b></div>
        <div class="storage-item"><span>4 rank 可读结果</span><b>≈30 <small>GB</small></b></div>
        <div class="storage-item is-hot"><span>压缩归档</span><b>≈7.89 <small>GiB</small></b></div>
      </div>
      <div class="figure-note"><b>TIME_TOTAL = 212.703224 s</b> 是带 profiler 的单次推理值。这个数字只作诊断，不能与未采集的 227.68 s 直接比较得出加速结论；压缩包已通过 pigz -t 与 Windows 端 Get-FileHash 校验。</div>
    </figure>`;

const operators = [
  { name: 'Mul', share: 17.30, color: '#ef6a2e' },
  { name: 'Cast', share: 11.68, color: '#e3a421' },
  { name: 'FusedInferAttentionScore', share: 11.64, color: '#1d4ed8' },
  { name: 'MatMulV3', share: 11.57, color: '#0f9488' },
  { name: 'GroupedMatmul', share: 8.92, color: '#7c5cd6' },
  { name: 'ClipByValueV2', share: 8.31, color: '#d9536f' },
  { name: '其他算子', share: 30.58, color: '#d8ceb9' }
];
let cumulativeShare = 0;
const gradientStops = operators.map((op) => {
  const start = cumulativeShare;
  cumulativeShare = Number((cumulativeShare + op.share).toFixed(2));
  return `${op.color} ${start.toFixed(2)}% ${cumulativeShare.toFixed(2)}%`;
});
const operatorLegend = operators
  .map((op) => `<div class="legend-item"><i style="background:${op.color}"></i><span class="legend-name">${esc(op.name)}</span><span class="legend-val">${op.share.toFixed(2)}%</span></div>`)
  .join('\n          ');
const operatorAria = `四卡合并算子累计耗时占比环形图：${operators.map((op) => `${op.name} ${op.share.toFixed(2)}%`).join('，')}。`;

const operatorFigure = `<figure class="figure" aria-labelledby="fig-operator-title">
      <figcaption class="figure-head"><span class="figure-no">FIG. 03</span><span class="figure-title" id="fig-operator-title">算子时间都花在哪？</span><span class="figure-unit">四卡合并 · 设备侧累计</span></figcaption>
      <div class="hotspot-layout">
        <div class="donut-wrap">
          <div class="donut" style="background:conic-gradient(${gradientStops.join(', ')})" role="img" aria-label="${operatorAria}">
            <div class="donut-center"><b>609.967<small>s</small></b><span>四卡算子累计</span></div>
          </div>
        </div>
        <div class="legend" aria-label="算子占比图例">
          ${operatorLegend}
        </div>
      </div>
      <div class="hotspot-highlights">
        <div class="hotspot-card is-orange"><span class="hotspot-kicker">VECTOR / ELEMENTWISE / CAST</span><b>47.64%</b><span class="hotspot-name">向量 / 逐元素 / 类型转换</span><small>Mul · Cast · ClipByValueV2 · Add · Sigmoid</small></div>
        <div class="hotspot-card is-teal"><span class="hotspot-kicker">CORE COMPUTE</span><b>35.46%</b><span class="hotspot-name">核心矩阵 / 注意力 / MoE 矩阵乘</span><small>FusedInferAttentionScore · MatMulV3 · GroupedMatmul · BatchMatMulV3</small></div>
      </div>
      <div class="figure-note"><b>口径：</b>设备侧算子累计 609.967 s 是四卡并行、重叠后的累计值，不等于单次墙钟 TIME_TOTAL；占比为四 rank 的 op_statistic.csv 汇总，前六类合计约 69.42%，其余归入“其他算子”。</div>
    </figure>`;

const rankLoads = [
  { name: 'rank 0', sec: 153.258, color: '#1d4ed8' },
  { name: 'rank 1', sec: 154.381, color: '#0f9488' },
  { name: 'rank 2', sec: 153.982, color: '#7c5cd6' },
  { name: 'rank 3', sec: 148.346, color: '#ef6a2e' }
];
const maxRankSec = Math.max(...rankLoads.map((r) => r.sec));
const rankRows = rankLoads
  .map((r) => `<div class="rank-row" style="--bar-color:${r.color}">
          <div class="rank-label"><i></i>${r.name}</div>
          <div class="rank-track"><div class="rank-fill" style="width:${((r.sec / maxRankSec) * 100).toFixed(2)}%"></div></div>
          <div class="rank-value">${r.sec.toFixed(3)}<small> s</small></div>
        </div>`)
  .join('\n        ');
const rankAria = `四卡累计算子时间条形图：${rankLoads.map((r) => `${r.name} ${r.sec.toFixed(3)} 秒`).join('；')}。`;

const rankFigure = `<figure class="figure" aria-labelledby="fig-rank-title">
      <figcaption class="figure-head"><span class="figure-no">FIG. 04</span><span class="figure-title" id="fig-rank-title">四张卡，负载很接近</span><span class="figure-unit">累计算子时间 / 秒</span></figcaption>
      <div class="rank-chart" role="img" aria-label="${rankAria}">
        ${rankRows}
      </div>
      <div class="stat-pills"><span class="stat-pill">均值 <b>152.492 s</b></span><span class="stat-pill">相对均值最大偏差 <b>−2.72%</b></span><span class="stat-pill">极差 <b>约 3.96%</b></span></div>
      <div class="figure-note"><b>观察：</b>柱长从 0 起算，四卡累计算子时间差距不大。不过 rank0 的 Stage / Free / Preparing 与其他 rank 存在差异，需结合完整时间线再判断主 rank 编排、编码、等待或重叠的影响。</div>
    </figure>`;

const deliverables = [
  { type: 'DOCX', name: 'MAGI-2_Preview_测试与Profile分析报告.docx', note: '8 页中文报告 · 核心交付物', color: '#1d4ed8', wide: true },
  { type: 'CSV', name: 'MAGI-2_Profile_四Rank汇总.csv', note: '四 Rank 汇总表', color: '#0f9488' },
  { type: 'ZIP', name: 'MAGI-2_测试结果摘要包.zip', note: '轻量摘要包 · 先给老师快速阅读', color: '#ef6a2e' },
  { type: 'TAR', name: 'magi2_profile_parsed.tar.gz', note: '完整解析结果 · 8,469,238,398 字节 · 约 7.89 GiB', color: '#7c5cd6' },
  { type: 'MP4', name: 'magi2_272p_100steps_seed42.mp4', note: '狐狸基线视频 · 1,924,916 字节 · 10 秒', color: '#d9536f' }
];
const deliverableItems = deliverables
  .map((f) => `<li class="deliverable${f.wide ? ' is-wide' : ''}" style="--file-color:${f.color}"><span class="file-badge">${f.type}</span><div><b class="file-name">${esc(f.name)}</b><small>${esc(f.note)}</small></div></li>`)
  .join('\n          ');

const deliverableFigure = `<figure class="figure" aria-labelledby="fig-deliverables-title">
      <figcaption class="figure-head"><span class="figure-no">FIG. 05</span><span class="figure-title" id="fig-deliverables-title">这次留下的交付物</span><span class="figure-unit">保存在服务器桌面</span></figcaption>
      <ul class="deliverables" aria-label="交付物清单">
          ${deliverableItems}
      </ul>
      <div class="figure-note"><b>怎么读：</b>先看摘要包或 8 页中文报告；完整 profile 压缩包与狐狸基线视频可按需通过共享盘或移动介质提供。完整时间线可用 MindStudio Insight（msInsight）或兼容 Perfetto / Profiler 的工具查看。</div>
    </figure>`;

const figuresByNum = {
  '05': stepFigure,
  '06': profileFigure,
  '07': operatorFigure + '\n    ' + rankFigure,
  '08': deliverableFigure
};

const articleSections = sectionData
  .map((s) => {
    if (s.isSummary) {
      return `<section class="summary" id="${s.id}" aria-labelledby="${s.id}-title">
      <div class="summary-top"><span class="summary-caption">先看结论 · ONE-PARAGRAPH SUMMARY</span><span class="summary-len">${s.plain.length.toLocaleString('en-US')} 字符</span></div>
      <h2 id="${s.id}-title">${esc(s.label)}<a class="anchor" href="#${s.id}" aria-label="本节链接">#</a></h2>
      ${s.html}
    </section>`;
    }
    return `<section class="wiki-section" id="${s.id}">
      <div class="chapter-head">
        <div class="chapter-no" aria-hidden="true">${esc(s.num)}</div>
        <div><div class="chapter-kicker">CHAPTER ${esc(s.num)} · ${esc(sectionMeta[s.num] || 'FIELD NOTE')}</div><h2>${esc(s.label)}<a class="anchor" href="#${s.id}" aria-label="本节链接">#</a></h2></div>
      </div>
      ${s.html}
      ${figuresByNum[s.num] || ''}
    </section>`;
  })
  .join('\n');

const searchIndex = JSON.stringify(sectionData.map((s) => ({ id: s.id, title: s.label, num: s.num, text: s.plain })));

const routeSteps = [
  { num: '01', title: '备好权重', detail: '6 个目录 · 89 文件 · 约 286 GiB' },
  { num: '02', title: '打通容器', detail: 'vLLM-Omni 稳定镜像 · NPU 张量验证' },
  { num: '03', title: '跑通基线', detail: '100 步狐狸 · HTTP 200 · 227.68 s' },
  { num: '04', title: '探索参数', detail: '10 / 25 / 50 步 · 提示词 · seed' },
  { num: '05', title: '性能 Profile', detail: '采样 4 rank · 算子热点 · 负载' }
];
const routeItems = routeSteps
  .map((r) => `<li class="route-item"><span class="route-dot">${r.num}</span><div class="route-copy"><b>${r.title}</b><span>${r.detail}</span></div></li>`)
  .join('\n        ');

const css = String.raw`
:root{
  --ink:#152633; --ink-soft:#334957; --muted:#6d7c85; --line:#ded5c2; --line-soft:#ece4d2;
  --paper:#f4efe3; --paper-2:#fffcf4; --blue:#1d4ed8; --blue-ink:#16418f; --blue-soft:#e8f0ff;
  --orange:#ef6a2e; --orange-dark:#ba4c17; --orange-soft:#fff0e3; --yellow:#ffd166;
  --teal:#0f766e; --teal-soft:#e8f5f2; --green:#167a54; --plum:#6d4fc7;
  --shadow:0 20px 54px rgba(55,42,20,.09); --mono:"Cascadia Code","JetBrains Mono",Consolas,"Microsoft YaHei",monospace;
  --serif:"Noto Serif SC","Source Han Serif SC","Songti SC","STSong","SimSun",Georgia,serif;
  --sans:"Segoe UI","Microsoft YaHei","PingFang SC","Noto Sans SC",sans-serif;
}
*{box-sizing:border-box}
html{scroll-behavior:smooth;scroll-padding-top:88px}
body{margin:0;color:var(--ink);font-family:var(--sans);font-size:16px;line-height:1.85;-webkit-font-smoothing:antialiased;background-color:var(--paper);background-image:radial-gradient(rgba(21,38,51,.105) .8px,transparent .9px);background-size:22px 22px}
::selection{background:#ffd166;color:#152633}
a{color:var(--blue);text-decoration:none}
a:hover{text-decoration:underline}
button{font:inherit}
.skip{position:absolute;left:-9999px;top:0;background:var(--paper-2);padding:8px 14px;z-index:99}
.skip:focus{left:12px;top:12px}
#readingProgress{position:fixed;top:0;left:0;height:3px;width:0;background:linear-gradient(90deg,var(--orange),var(--yellow));z-index:100;transition:width .08s linear}

/* top bar */
.topbar{position:sticky;top:0;z-index:60;height:68px;background:rgba(250,247,239,.92);backdrop-filter:blur(14px);border-bottom:1px solid rgba(21,38,51,.12);display:flex;align-items:center;justify-content:space-between;padding:0 30px;gap:18px}
.brand{display:flex;align-items:center;gap:11px;color:var(--ink);font-size:19px;font-weight:800;letter-spacing:-.005em;white-space:nowrap}
.brand:hover{text-decoration:none}
.brand-mark{position:relative;width:36px;height:36px;border-radius:11px 11px 11px 4px;background:var(--ink);color:#fff7e6;font-family:Georgia,"Times New Roman",serif;font-style:italic;font-weight:800;font-size:25px;line-height:33px;text-align:center;box-shadow:3px 3px 0 var(--orange);transform:rotate(-2deg)}
.brand-mark i{position:absolute;right:5px;top:5px;width:5px;height:5px;border-radius:50%;background:var(--yellow);display:block}
.brand-name{font-family:Georgia,"Times New Roman","Microsoft YaHei",serif;font-weight:800;letter-spacing:.005em}
.brand-name b{font-style:italic;font-weight:800;font-family:Georgia,"Times New Roman",serif;color:var(--ink);margin-right:1px}
.brand-divider{color:#b9ad96;font-weight:400;margin:0 1px}
.brand-sub{font-weight:500;color:var(--muted);font-size:13.5px;letter-spacing:.01em}
.top-actions{display:flex;align-items:center;gap:10px}
.top-chip{display:inline-flex;align-items:center;gap:7px;font-size:12px;font-weight:700;color:#256050;background:#e9f5ef;border:1px solid #bee0d3;border-radius:999px;padding:4px 11px;white-space:nowrap}
.top-chip i{width:7px;height:7px;border-radius:50%;background:#20a46b;display:inline-block;box-shadow:0 0 0 3px rgba(32,164,107,.14)}
.search-btn{display:inline-flex;align-items:center;gap:8px;border:1px solid #d9cdb7;background:#fffaf0;color:var(--ink-soft);border-radius:10px;padding:7px 12px;font-size:13px;cursor:pointer;transition:.15s}
.search-btn:hover{border-color:#a9bedf;background:#fff;color:var(--blue-ink);box-shadow:0 4px 12px rgba(29,78,216,.08)}
.search-btn svg{width:16px;height:16px}
.search-btn kbd{font:12px/1.2 Consolas,monospace;background:#fff;border:1px solid #ddd0b9;border-radius:5px;padding:2px 6px;color:var(--muted)}

/* cover */
.wrap{max-width:1280px;margin:0 auto;padding:30px 24px 78px}
.hero{position:relative;display:grid;grid-template-columns:minmax(0,1fr) 318px;gap:46px;align-items:center;overflow:hidden;background-color:#12283a;background-image:linear-gradient(rgba(255,255,255,.045) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.045) 1px,transparent 1px);background-size:34px 34px;color:#fdf7e9;border-radius:30px 30px 30px 8px;padding:48px 52px 52px;box-shadow:0 26px 58px rgba(18,40,58,.23)}
.hero::before{content:"";position:absolute;left:-90px;bottom:-160px;width:410px;height:410px;border-radius:50%;background:radial-gradient(circle,rgba(239,106,46,.28),rgba(239,106,46,0) 68%);pointer-events:none}
.hero::after{content:"notes / 01";position:absolute;right:320px;bottom:-15px;font:italic 800 92px/1 Georgia,serif;color:rgba(255,255,255,.035);letter-spacing:-.03em;pointer-events:none;white-space:nowrap}
.hero-copy{position:relative;z-index:1;min-width:0}
.hero-kicker{display:inline-flex;align-items:center;gap:10px;font:700 12px/1.4 var(--mono);letter-spacing:.16em;text-transform:uppercase;color:var(--yellow);margin-bottom:19px}
.hero-kicker::before{content:"";width:28px;height:2px;background:var(--orange);display:inline-block}
.hero h1{font-family:var(--serif);font-weight:900;font-size:clamp(34px,4.2vw,55px);line-height:1.24;letter-spacing:.004em;margin:0 0 23px;color:#fffaf0;text-wrap:balance}
.hero h1 .title-model{display:block;color:var(--yellow);font-family:Georgia,"Times New Roman",serif;font-style:italic;letter-spacing:-.02em;margin-bottom:1px}
.hero h1 .title-rest{display:block}
.hero-lead{font-size:16.5px;line-height:1.98;color:#c9d7df;max-width:720px;margin:0 0 23px}
.hero-lead strong{color:#fff7df;font-weight:700}
.hero-byline{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:17px}
.hero-avatar{width:44px;height:44px;flex:none;border-radius:50%;display:grid;place-items:center;background:var(--yellow);color:var(--ink);font:italic 800 27px Georgia,serif;box-shadow:0 0 0 2px rgba(255,255,255,.22),3px 3px 0 rgba(0,0,0,.18)}
.hero-byline b{display:block;color:#fff;font-size:15px;line-height:1.45}
.hero-byline small{display:block;color:#9eb4c4;font-size:12.5px;line-height:1.5;font-family:var(--mono)}
.hero-meta{display:flex;flex-wrap:wrap;gap:8px}
.hero-meta span{font-size:12.5px;line-height:1.6;padding:4px 11px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.06);border-radius:6px;color:#d7e5ee;font-family:var(--mono)}

.run-note{position:relative;z-index:1;justify-self:end;width:100%;max-width:318px;background:#fffaf0;color:var(--ink);padding:28px 23px 22px;border:1px solid #e7dac1;border-radius:5px 18px 18px 18px;transform:rotate(1.6deg);box-shadow:12px 14px 0 rgba(0,0,0,.19),0 20px 42px rgba(0,0,0,.26)}
.run-note::before{content:"";position:absolute;top:-13px;left:50%;width:98px;height:25px;margin-left:-49px;background:rgba(255,193,7,.78);box-shadow:0 1px 2px rgba(0,0,0,.09);transform:rotate(-3deg)}
.run-head{display:flex;justify-content:space-between;align-items:center;gap:12px;border-bottom:2px dashed #d9ccb2;padding-bottom:11px;margin-bottom:13px;font:800 10.5px var(--mono);letter-spacing:.14em;color:var(--orange-dark)}
.run-model{font:italic 800 27px/1.15 Georgia,"Times New Roman",serif;color:var(--ink);letter-spacing:-.02em}
.run-sub{font-size:12px;color:var(--muted);margin-top:3px;margin-bottom:16px}
.run-rows{display:flex;flex-direction:column;gap:8px;margin-bottom:17px}
.run-row{display:flex;justify-content:space-between;gap:12px;align-items:baseline;font-size:13px;line-height:1.6}
.run-row span:first-child{flex:none;color:var(--muted);font-size:12px}
.run-row span:last-child{text-align:right;font-weight:700;color:var(--ink)}
.run-stamps{display:flex;flex-wrap:wrap;gap:7px;border-top:1px solid #e9dec9;padding-top:13px}
.stamp{font:800 10.5px/1.4 var(--mono);letter-spacing:.04em;padding:3px 7px;border:1.5px solid currentColor;border-radius:5px;transform:rotate(-1.5deg)}
.stamp-ok{color:#167a54;background:#eaf6ef}
.stamp-step{color:#9a4718;background:#fff0e3}
.stamp-seed{color:#16418f;background:#eaf1ff;transform:rotate(1.3deg)}
.stamp-bf{color:#6d4fc7;background:#f0ecfb;transform:rotate(-.8deg)}

/* folded metric cards */
.metrics{position:relative;z-index:3;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px;margin:-27px 28px 0}
.metric{position:relative;background:var(--paper-2);border:1px solid #e0d6c1;border-radius:16px;padding:17px 18px 16px 21px;box-shadow:0 12px 28px rgba(55,42,20,.10);overflow:hidden;transition:transform .18s ease,box-shadow .18s ease}
.metric::before{content:"";position:absolute;left:0;top:0;bottom:0;width:4px;background:var(--accent)}
.metric:hover{transform:translateY(-3px);box-shadow:0 18px 32px rgba(55,42,20,.14)}
.metric-top{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px}
.metric-label{font:700 10.5px/1.5 var(--mono);letter-spacing:.09em;color:var(--muted);text-transform:uppercase}
.metric-icon{width:29px;height:29px;border-radius:9px;display:grid;place-items:center;color:var(--accent);background:var(--accent-soft);flex:none}
.metric-icon svg{width:17px;height:17px}
.metric-num{font-family:Georgia,"Times New Roman",serif;font-size:34px;font-weight:800;line-height:1.15;letter-spacing:-.025em;color:var(--ink)}
.metric-num small{font-family:var(--sans);font-size:13px;font-weight:700;color:var(--muted);margin-left:4px;letter-spacing:0}
.metric-desc{font-size:12.5px;line-height:1.65;color:var(--ink-soft);margin-top:3px}
.m-blue{--accent:#1d4ed8;--accent-soft:#e8f0ff}
.m-orange{--accent:#e35d22;--accent-soft:#fff0e3}
.m-teal{--accent:#0f766e;--accent-soft:#e8f5f2}
.m-plum{--accent:#6d4fc7;--accent-soft:#f0ecfb}

/* little route map */
.route{margin-top:28px;padding:21px 24px 20px;background:rgba(255,252,244,.78);border:1px dashed #cbbc9f;border-radius:18px}
.route-head{display:flex;align-items:baseline;gap:12px;flex-wrap:wrap;margin-bottom:17px}
.route-title{font-family:var(--serif);font-size:20px;font-weight:800;color:var(--ink);letter-spacing:.01em}
.route-sub{font-size:12px;color:var(--muted)}
.route-list{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:12px;position:relative}
.route-list::before{content:"";position:absolute;top:15px;left:5%;right:5%;border-top:2px dashed #d8c9ac;z-index:0}
.route-item{position:relative;z-index:1;min-width:0}
.route-dot{display:inline-flex;align-items:center;justify-content:center;min-width:50px;height:31px;padding:0 9px;background:var(--paper-2);border:2px solid var(--ink);border-radius:999px;font:800 11px var(--mono);letter-spacing:.04em;color:var(--ink);box-shadow:2px 2px 0 rgba(21,38,51,.13);margin-bottom:8px}
.route-item:nth-child(3) .route-dot{background:#e8f0ff;border-color:#1d4ed8;color:#16418f}
.route-item:last-child .route-dot{background:var(--orange);border-color:var(--orange);color:#fff;box-shadow:2px 2px 0 rgba(21,38,51,.16)}
.route-copy b{display:block;font-size:14px;line-height:1.5;color:var(--ink);margin-bottom:1px}
.route-copy span{display:block;font-size:12px;line-height:1.65;color:var(--muted)}

/* reading layout */
.layout{display:grid;grid-template-columns:252px minmax(0,1fr);gap:28px;align-items:start;margin-top:30px}
.sidebar{position:sticky;top:91px;display:flex;flex-direction:column;gap:14px;min-width:0}
.author-card{position:relative;overflow:hidden;background:var(--ink);color:#f8f1e4;border-radius:18px 18px 18px 5px;padding:19px 18px 16px;box-shadow:0 14px 28px rgba(18,40,58,.18)}
.author-card::after{content:"why";position:absolute;right:-5px;bottom:-28px;font:italic 800 88px/1 Georgia,serif;color:rgba(255,255,255,.055);pointer-events:none}
.author-head{position:relative;z-index:1;display:flex;align-items:center;gap:12px}
.author-avatar{width:48px;height:48px;flex:none;border-radius:50%;display:grid;place-items:center;background:var(--yellow);color:var(--ink);font:italic 800 29px Georgia,serif;box-shadow:0 0 0 3px rgba(255,255,255,.14)}
.author-name{font:italic 800 25px/1.1 Georgia,"Times New Roman",serif;color:#fffaf0}
.author-role{font:600 10.5px/1.65 var(--mono);letter-spacing:.06em;color:#a9c0d0;margin-top:2px}
.author-bio{position:relative;z-index:1;font-size:12.8px;line-height:1.82;color:#cfdae2;margin:14px 0 14px}
.author-meta{position:relative;z-index:1;display:flex;align-items:center;justify-content:space-between;gap:8px;border-top:1px solid rgba(255,255,255,.13);padding-top:11px;font-size:11px;color:#a9c0d0}
.author-meta b{font:700 11.5px var(--mono);letter-spacing:.05em;color:var(--yellow)}

.toc-card{background:var(--paper-2);border:1px solid #e1d7c3;border-radius:16px;padding:15px 10px 11px;box-shadow:0 8px 24px rgba(55,42,20,.06)}
.toc-head{display:flex;align-items:baseline;justify-content:space-between;gap:8px;padding:0 9px 9px;margin-bottom:7px;border-bottom:1px solid var(--line-soft)}
.toc-title{font:800 10.5px var(--mono);letter-spacing:.13em;color:var(--orange-dark)}
.toc-total{font:600 10px var(--mono);letter-spacing:.05em;color:var(--muted)}
.toc{display:flex;flex-direction:column;gap:1px}
.toc a{display:flex;align-items:flex-start;gap:8px;padding:7px 9px;border-radius:8px;color:#344a59;font-size:13px;line-height:1.55;transition:.14s;box-shadow:inset 3px 0 0 transparent}
.toc a:hover{background:#f8f1e2;text-decoration:none;color:var(--orange-dark)}
.toc a.active{background:#eaf1ff;color:var(--blue-ink);font-weight:700;box-shadow:inset 3px 0 0 var(--blue)}
.toc-num{font:700 10.5px/1.9 var(--mono);color:#a18f75;min-width:19px}
.toc a.active .toc-num{color:var(--blue)}

.margin-note{position:relative;background:#fff2ce;border:1px solid #edd58f;border-radius:4px 16px 16px 16px;padding:18px 16px 14px;box-shadow:4px 4px 0 rgba(224,168,42,.16);transform:rotate(-.55deg)}
.margin-note::before{content:"";position:absolute;top:-10px;left:22px;width:62px;height:19px;background:rgba(239,106,46,.30);transform:rotate(-4deg)}
.margin-note-label{display:flex;align-items:center;gap:7px;font:800 10.5px var(--mono);letter-spacing:.1em;color:#94530c;margin-bottom:6px}
.margin-note-label::before{content:"";width:6px;height:6px;border-radius:50%;background:var(--orange)}
.margin-note p{margin:0 0 8px;font-size:12px;line-height:1.82;color:#5e4921}
.margin-note p:last-child{margin-bottom:0}
.margin-note b{color:#7c470b}
.margin-note kbd{font:11px/1.3 Consolas,monospace;background:rgba(255,255,255,.55);border:1px solid #d9b96a;border-radius:4px;padding:1px 4px;color:#70460e}

/* paper article */
.article{position:relative;min-width:0;background:var(--paper-2);border:1px solid #e2d8c3;border-radius:4px 24px 24px 24px;box-shadow:var(--shadow);padding:20px 54px 44px}
.article::before{content:"";position:absolute;left:-1px;top:-1px;width:90px;height:8px;background:var(--orange);border-radius:3px 0 6px 0}
.summary{position:relative;margin-top:20px;padding:27px 28px 28px;border-radius:4px 18px 18px 18px;border:1px solid #c9ddf5;background:linear-gradient(135deg,#eff6ff 0%,#f8fbf3 100%);box-shadow:6px 6px 0 rgba(29,78,216,.07);scroll-margin-top:88px}
.summary::before{content:"TL;DR";position:absolute;top:-13px;left:24px;background:var(--blue);color:#fff;font:700 11px var(--mono);letter-spacing:.13em;padding:4px 10px;border-radius:6px;transform:rotate(-1.6deg);box-shadow:2px 2px 0 rgba(21,38,51,.17)}
.summary-top{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:4px}
.summary-caption{font:700 10.5px var(--mono);letter-spacing:.08em;color:#566f8f}
.summary-len{font:600 11px var(--mono);color:#7890a7;white-space:nowrap}
.summary h2{font-family:var(--serif);font-size:29px;line-height:1.5;color:var(--ink);margin:0 0 12px;font-weight:800}
.summary p{font-size:16.4px;line-height:2.08;text-align:justify;color:#20384c;letter-spacing:.005em;margin:0;overflow-wrap:anywhere}
.summary p + p{margin-top:14px}
.summary code{font-family:var(--mono);font-size:.86em;background:#e8f2f1;color:#0b6170;border:1px solid #cbe3df;border-radius:5px;padding:1px 5px;overflow-wrap:anywhere;word-break:break-word}
.anchor{display:inline-block;margin-left:8px;font-family:var(--sans);font-size:18px;font-weight:400;color:#b9aa91;opacity:0;transition:.15s}
.summary:hover .anchor,.wiki-section:hover .anchor{opacity:1}
.anchor:hover{text-decoration:none;color:var(--orange)}

.wiki-section{padding-top:43px;scroll-margin-top:88px}
.wiki-section + .wiki-section{border-top:1px dashed #d9ceb8;margin-top:39px}
.chapter-head{display:flex;align-items:flex-start;gap:15px;margin-bottom:17px}
.chapter-no{flex:none;min-width:59px;padding:7px 8px 5px;text-align:center;font-family:Georgia,"Times New Roman",serif;font-size:34px;font-weight:800;line-height:1.05;color:var(--orange-dark);background:#fff3dc;border:1px solid #efd599;border-radius:11px;box-shadow:2px 2px 0 rgba(239,106,46,.13)}
.chapter-kicker{font:700 10px/1.5 var(--mono);letter-spacing:.13em;color:var(--muted);margin:2px 0 5px}
.chapter-head h2{font-family:var(--serif);font-size:28px;line-height:1.42;font-weight:800;letter-spacing:.005em;color:var(--ink);margin:0}
.wiki-section p{font-size:16.5px;line-height:2.04;letter-spacing:.006em;text-align:justify;color:#263a4a;margin:0 0 18px;overflow-wrap:anywhere}
.wiki-section p:last-child{margin-bottom:0}
.wiki-section code,.summary code,.figure code{font-family:var(--mono);font-size:.86em;overflow-wrap:anywhere;word-break:break-word}
.wiki-section p code{background:#edf5f4;color:#0b6170;border:1px solid #d1e5e1;border-radius:5px;padding:1px 5px}

/* figures */
.figure{position:relative;margin:28px 0 4px;padding:21px 24px 19px;border:1px solid #ded3bd;border-radius:18px 18px 18px 4px;background:#fbf6ea;box-shadow:4px 4px 0 rgba(21,38,51,.055);break-inside:avoid}
.figure-head{display:flex;align-items:center;flex-wrap:wrap;gap:9px 10px;margin:0 0 18px}
.figure-no{display:inline-block;background:var(--ink);color:#fff7e6;font:700 10px var(--mono);letter-spacing:.1em;padding:4px 8px;border-radius:5px;transform:rotate(-1.4deg);white-space:nowrap}
.figure-title{font-family:var(--serif);font-size:19px;line-height:1.5;font-weight:800;color:var(--ink)}
.figure-unit{margin-left:auto;font:600 11px var(--mono);color:var(--muted);white-space:nowrap}
.figure-note{margin-top:17px;padding-top:13px;border-top:1px dashed #d9ceb7;font-size:12.5px;line-height:1.82;color:#6d6250;overflow-wrap:anywhere}
.figure-note b{color:#39495a}

.steps-chart{display:flex;flex-direction:column;gap:10px}
.step-row{display:grid;grid-template-columns:88px minmax(0,1fr) 83px;gap:12px;align-items:center}
.step-label{font:700 12.5px/1.5 var(--mono);color:var(--ink-soft)}
.step-label small{display:block;font:600 10px/1.45 var(--sans);color:var(--blue-ink);margin-top:-1px}
.step-track{height:26px;background:#eee5d4;border-radius:7px;overflow:hidden}
.step-fill{height:100%;border-radius:6px;background:linear-gradient(90deg,#e1a523,#edb94c);box-shadow:inset 0 0 0 1px rgba(152,97,9,.08)}
.step-row:nth-child(2) .step-fill{background:linear-gradient(90deg,#e27e28,#f1a451)}
.step-row:nth-child(3) .step-fill{background:linear-gradient(90deg,#df603d,#ed8f66)}
.step-row.is-baseline .step-fill{background:linear-gradient(90deg,#1d4ed8,#3d73ec)}
.step-value{font:700 13px var(--mono);color:var(--ink);text-align:right;white-space:nowrap}
.step-value small{font-size:11px;color:var(--muted);font-weight:500;margin-left:2px}
.step-row.is-baseline .step-value{color:var(--blue-ink);font-weight:800}

.figure-terminal{background-color:#112535;background-image:linear-gradient(rgba(255,255,255,.032) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.032) 1px,transparent 1px);background-size:24px 24px;color:#eff5f7;border-color:#112535;box-shadow:5px 5px 0 rgba(239,106,46,.26)}
.figure-terminal .figure-no{background:var(--orange);color:#fff}
.figure-terminal .figure-title{color:#fff8e8}
.figure-terminal .figure-unit{color:#90aab9}
.figure-terminal .figure-note{color:#b8c9d4;border-color:rgba(255,255,255,.16)}
.figure-terminal .figure-note b{color:var(--yellow)}
.profile-flow{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:9px}
.flow-node{position:relative;min-width:0;min-height:115px;padding:12px 11px 11px;background:rgba(255,255,255,.055);border:1px solid rgba(255,255,255,.125);border-radius:11px}
.flow-node:not(:last-child)::after{content:"›";position:absolute;right:-9px;top:42%;z-index:2;width:16px;height:16px;line-height:14px;text-align:center;font:700 18px/14px var(--mono);color:#f3a76d;background:#112535;border-radius:50%}
.flow-step{font:700 9.5px/1.4 var(--mono);letter-spacing:.08em;color:#7ed9d0;margin-bottom:7px}
.flow-node code{display:block;font:600 11.5px/1.55 var(--mono);color:var(--yellow);background:none;border:0;border-radius:0;padding:0;white-space:normal;overflow-wrap:anywhere;font-size:11.5px}
.flow-node b{display:block;font-size:12.5px;line-height:1.55;color:#fff5e3}
.flow-node small{display:block;font-size:10.5px;line-height:1.65;color:#9eb1c0;margin-top:5px;overflow-wrap:anywhere}
.storage-strip{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-top:12px}
.storage-item{padding:11px 13px;border:1px solid rgba(255,255,255,.11);border-radius:10px;background:rgba(255,255,255,.035)}
.storage-item span{display:block;font-size:11px;color:#9eb1c0;line-height:1.5}
.storage-item b{display:block;font:800 21px/1.35 Georgia,serif;letter-spacing:-.01em;color:#f3f8fb}
.storage-item b small{font:600 11px var(--mono);color:#9eb1c0;letter-spacing:0}
.storage-item.is-hot{border-color:rgba(255,209,102,.36);background:rgba(255,209,102,.085)}
.storage-item.is-hot b{color:var(--yellow)}

.hotspot-layout{display:grid;grid-template-columns:186px minmax(0,1fr);gap:24px;align-items:center}
.donut-wrap{display:flex;align-items:center;justify-content:center}
.donut{position:relative;width:176px;height:176px;border-radius:50%;flex:none;box-shadow:0 8px 20px rgba(55,42,20,.10)}
.donut::before{content:"";position:absolute;inset:27px;border-radius:50%;background:#fbf6ea;box-shadow:0 0 0 1px rgba(21,38,51,.04)}
.donut-center{position:absolute;inset:0;z-index:1;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;line-height:1.2}
.donut-center b{font:800 23px/1.2 Georgia,serif;letter-spacing:-.025em;color:var(--ink)}
.donut-center b small{font:700 11px var(--sans);color:var(--muted);margin-left:1px;letter-spacing:0}
.donut-center span{font-size:11px;color:var(--muted);margin-top:4px;letter-spacing:.02em}
.legend{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 12px;min-width:0}
.legend-item{display:grid;grid-template-columns:10px minmax(0,1fr) auto;align-items:center;gap:7px;min-width:0;font-size:12px;line-height:1.55}
.legend-item i{width:9px;height:9px;border-radius:3px;display:block}
.legend-name{font-family:var(--mono);font-size:11.5px;color:#314654;overflow-wrap:anywhere;line-height:1.45}
.legend-val{font:700 11.5px var(--mono);color:var(--ink);white-space:nowrap}
.hotspot-highlights{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:11px;margin-top:19px}
.hotspot-card{border-radius:13px;padding:14px 16px 13px;border:1px solid transparent;min-width:0}
.hotspot-card.is-orange{background:#fff0e2;border-color:#f6caa9}
.hotspot-card.is-teal{background:#e9f5f1;border-color:#bfe0d6}
.hotspot-kicker{display:block;font:700 9px/1.5 var(--mono);letter-spacing:.07em;color:#aa571f;margin-bottom:3px}
.hotspot-card.is-teal .hotspot-kicker{color:#156b62}
.hotspot-card b{display:block;font:800 29px/1.2 Georgia,serif;letter-spacing:-.02em;color:#bc4917}
.hotspot-card.is-teal b{color:#0d7168}
.hotspot-name{display:block;font-size:12.5px;font-weight:700;line-height:1.6;color:var(--ink);margin-top:1px}
.hotspot-card small{display:block;font:500 10.5px/1.65 var(--mono);color:#726b5e;margin-top:4px;overflow-wrap:anywhere}

.rank-chart{display:flex;flex-direction:column;gap:9px}
.rank-row{display:grid;grid-template-columns:68px minmax(0,1fr) 91px;gap:11px;align-items:center}
.rank-label{display:flex;align-items:center;gap:6px;font:700 12px var(--mono);color:var(--ink-soft);white-space:nowrap}
.rank-label i{width:8px;height:8px;border-radius:50%;background:var(--bar-color);display:inline-block;flex:none}
.rank-track{height:23px;border-radius:6px;background:#eee5d4;overflow:hidden}
.rank-fill{height:100%;border-radius:6px;background:var(--bar-color)}
.rank-value{font:700 12.5px var(--mono);color:var(--ink);text-align:right;white-space:nowrap}
.rank-value small{font-size:10.5px;font-weight:500;color:var(--muted)}
.stat-pills{display:flex;flex-wrap:wrap;gap:8px;margin-top:16px}
.stat-pill{display:inline-flex;align-items:center;gap:5px;background:rgba(255,255,255,.64);border:1px solid #e1d6bf;border-radius:999px;padding:4px 11px;font-size:12px;line-height:1.6;color:var(--muted)}
.stat-pill b{font-family:var(--mono);font-size:11.5px;color:var(--ink)}

.deliverables{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.deliverable{display:flex;align-items:flex-start;gap:12px;min-width:0;padding:11px 12px;border:1px solid #e4d9c2;border-radius:12px;background:rgba(255,255,255,.55)}
.deliverable.is-wide{grid-column:1/-1;background:#f2f7ff;border-color:#cbdcf5}
.file-badge{flex:none;min-width:50px;height:42px;padding:0 6px;display:grid;place-items:center;border-radius:9px;background:var(--file-color);color:#fff;font:800 10px var(--mono);letter-spacing:.03em;box-shadow:2px 2px 0 rgba(21,38,51,.10);transform:rotate(-1.2deg)}
.deliverable:nth-child(even) .file-badge{transform:rotate(1.2deg)}
.deliverable div{min-width:0}
.file-name{display:block;font:700 13px/1.65 var(--mono);color:var(--ink);overflow-wrap:anywhere}
.deliverable small{display:block;font-size:11.5px;line-height:1.65;color:var(--muted);margin-top:2px}

.scope-banner{display:flex;align-items:flex-start;gap:13px;margin-top:34px;padding:17px 19px;border:1px solid #eac6a9;border-radius:5px 16px 16px 16px;background:#fff4e8;box-shadow:3px 3px 0 rgba(239,106,46,.08)}
.scope-icon{flex:none;width:27px;height:27px;border-radius:50%;display:grid;place-items:center;background:var(--orange);color:#fff;font:800 17px Georgia,serif;line-height:1;margin-top:2px;transform:rotate(-4deg)}
.scope-banner b{display:block;font-size:13.5px;color:#7e3f17;margin-bottom:2px}
.scope-banner p{margin:0;font-size:12.5px;line-height:1.85;color:#6d4c33;text-align:left}

.wiki-footer{margin-top:37px;padding-top:22px;border-top:1px dashed #d8ccb5;display:flex;justify-content:space-between;align-items:flex-end;gap:16px;flex-wrap:wrap;color:#8c8271;font-size:12px;line-height:1.8}
.footer-sign{display:block;font-family:Georgia,var(--serif);font-style:italic;font-size:19px;line-height:1.5;color:var(--ink);margin-bottom:1px}
.footer-sign b{color:var(--orange-dark);font-weight:800}
.wiki-footer small{display:block;font-size:11.5px;font-family:var(--mono);color:var(--muted)}

.to-top{position:fixed;right:24px;bottom:26px;width:42px;height:42px;border-radius:50%;border:1px solid #d9cdb8;background:var(--paper-2);color:var(--ink-soft);box-shadow:0 6px 18px rgba(55,42,20,.14);cursor:pointer;opacity:0;visibility:hidden;transition:.2s;z-index:40;font-size:17px}
.to-top.show{opacity:1;visibility:visible}
.to-top:hover{color:var(--orange-dark);border-color:var(--orange);transform:translateY(-2px)}

dialog.search-dialog{width:min(680px,calc(100vw - 28px));max-height:min(70vh,640px);border:1px solid #d9ccb5;border-radius:18px;padding:0;background:var(--paper-2);color:var(--ink);box-shadow:0 30px 80px rgba(12,25,38,.36);overflow:hidden}
dialog.search-dialog::backdrop{background:rgba(10,24,38,.56);backdrop-filter:blur(3px)}
.search-head{display:flex;align-items:center;gap:10px;padding:15px 18px;border-bottom:1px solid var(--line-soft)}
.search-head svg{width:19px;height:19px;color:#8d7d67;flex:none}
#searchInput{flex:1;border:0;outline:0;font:inherit;font-size:16px;color:var(--ink);background:transparent;padding:2px 0}
#searchInput::placeholder{color:#a19581}
.close-search{border:1px solid #ddd0b9;background:#fff8eb;color:var(--muted);border-radius:7px;padding:3px 8px;font-size:12px;cursor:pointer}
.close-search:hover{border-color:#efb17d;color:var(--orange-dark)}
.search-hint{padding:10px 18px 0;font-size:12px;color:#978c7a}
.search-results{padding:9px 10px 12px;overflow:auto;max-height:calc(70vh - 118px)}
.search-result{display:block;width:100%;text-align:left;border:0;background:transparent;border-radius:10px;padding:11px 12px;cursor:pointer;color:inherit}
.search-result:hover,.search-result:focus{background:#fff1d3;outline:none}
.search-result b{display:block;font-size:14px;color:#173951;margin-bottom:2px}
.search-count{display:inline;font-weight:500;color:#8c7e68;font-size:12px;margin-left:2px}
.search-snippet{display:-webkit-box;font-size:12.5px;color:#6d7c85;line-height:1.65;overflow:hidden;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.search-empty{padding:22px 14px 26px;text-align:center;color:var(--muted);font-size:14px}
mark{background:#ffe27a;color:inherit;border-radius:2px;padding:0 1px}
@keyframes flash{0%{background-color:#fff0b8}100%{background-color:transparent}}
.wiki-section.flash{animation:flash 1.8s ease}

@media(max-width:1120px){
  .hero{grid-template-columns:minmax(0,1fr) 288px;gap:32px;padding:42px 38px 47px}
  .metrics{margin-left:16px;margin-right:16px}
  .article{padding-left:40px;padding-right:40px}
  .hotspot-layout{grid-template-columns:165px minmax(0,1fr);gap:18px}
  .donut{width:160px;height:160px}
  .donut::before{inset:25px}
}
@media(max-width:960px){
  .hero{grid-template-columns:1fr;gap:32px;padding:38px 32px 44px}
  .hero h1{font-size:clamp(34px,5.8vw,50px)}
  .run-note{justify-self:start;max-width:360px;transform:rotate(.9deg)}
  .metrics{grid-template-columns:repeat(2,minmax(0,1fr));margin:-25px 16px 0}
  .route-list{grid-template-columns:repeat(5,minmax(0,1fr));gap:9px}
  .layout{grid-template-columns:1fr;margin-top:24px}
  .sidebar{position:static;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;align-items:start}
  .author-card{grid-column:1;grid-row:1}
  .margin-note{grid-column:2;grid-row:1;transform:rotate(.4deg);margin-top:9px}
  .toc-card{grid-column:1/-1;grid-row:2;padding-bottom:12px}
  .toc{flex-direction:row;flex-wrap:wrap;gap:3px}
  .toc a{padding:6px 9px;font-size:12.5px;box-shadow:none}
  .toc a.active{box-shadow:inset 0 -2px 0 var(--blue)}
  .toc-num{display:none}
  .article{padding-left:30px;padding-right:30px}
  .profile-flow{grid-template-columns:repeat(3,minmax(0,1fr))}
  .flow-node{min-height:108px}
  .flow-node:not(:last-child)::after{display:none}
  .top-chip{display:none}
}
@media(max-width:760px){
  .topbar{height:62px;padding:0 16px}
  .brand-sub,.brand-divider{display:none}
  .search-btn kbd{display:none}
  .wrap{padding:18px 13px 56px}
  .hero{padding:32px 25px 36px;border-radius:23px 23px 23px 7px}
  .hero::after{display:none}
  .hero-lead{font-size:15.5px}
  .run-note{max-width:340px}
  .metrics{margin:-20px 8px 0;gap:10px}
  .metric{padding:14px 13px 13px 18px}
  .metric-num{font-size:29px}
  .metric-label{font-size:9.5px}
  .metric-desc{font-size:12px}
  .route{margin-top:20px;padding:18px 17px}
  .route-list{grid-template-columns:1fr;gap:13px}
  .route-list::before{display:none}
  .route-item{display:flex;align-items:flex-start;gap:11px}
  .route-dot{margin-bottom:0;min-width:46px;height:29px;flex:none}
  .route-copy{padding-top:1px}
  .sidebar{grid-template-columns:1fr}
  .author-card,.margin-note,.toc-card{grid-column:auto;grid-row:auto}
  .margin-note{transform:none;margin-top:10px}
  .toc-card{margin-top:0}
  .article{padding:17px 21px 34px;border-radius:4px 18px 18px 18px}
  .summary{padding:25px 19px 22px;margin-top:17px}
  .summary h2{font-size:25px}
  .summary p{font-size:15.7px;line-height:2;text-align:left}
  .wiki-section{padding-top:33px}
  .wiki-section + .wiki-section{margin-top:30px}
  .chapter-head{gap:11px}
  .chapter-no{min-width:49px;font-size:28px;padding:6px 6px 5px;border-radius:9px}
  .chapter-head h2{font-size:24px}
  .chapter-kicker{font-size:9px}
  .wiki-section p{font-size:15.8px;line-height:1.98;text-align:left}
  .figure{margin-top:23px;padding:18px 16px 16px;border-radius:15px 15px 15px 4px}
  .figure-title{font-size:17.5px}
  .figure-unit{margin-left:0;flex-basis:100%}
  .step-row{grid-template-columns:72px minmax(0,1fr) 76px;gap:8px}
  .rank-row{grid-template-columns:61px minmax(0,1fr) 82px;gap:8px}
  .profile-flow{grid-template-columns:repeat(2,minmax(0,1fr))}
  .hotspot-layout{grid-template-columns:1fr;gap:18px}
  .legend{gap:8px 12px}
  .hotspot-highlights{grid-template-columns:1fr}
  .deliverables{grid-template-columns:1fr}
  .deliverable.is-wide{grid-column:auto}
  .scope-banner{padding:15px 15px;margin-top:27px}
  .to-top{right:14px;bottom:17px;width:38px;height:38px}
}
@media(max-width:470px){
  .hero{padding:29px 20px 32px}
  .hero h1{font-size:31px}
  .hero-kicker{font-size:10.5px;letter-spacing:.11em}
  .hero-byline small{font-size:11px}
  .run-note{transform:none;padding-left:19px;padding-right:19px}
  .metrics{gap:9px}
  .metric{padding:13px 11px 12px 16px}
  .metric-num{font-size:25px}
  .metric-num small{font-size:11.5px;margin-left:2px}
  .metric-icon{display:none}
  .metric-desc{font-size:11.5px;line-height:1.6}
  .article{padding-left:16px;padding-right:16px}
  .summary{padding-left:16px;padding-right:16px}
  .summary-caption{font-size:9.5px}
  .summary-len{font-size:10px}
  .legend{grid-template-columns:1fr}
  .storage-strip{grid-template-columns:1fr}
  .storage-item{display:flex;justify-content:space-between;align-items:baseline;gap:10px}
  .figure{padding-left:13px;padding-right:13px}
  .step-row{grid-template-columns:63px minmax(0,1fr) 68px;gap:7px}
  .step-value{font-size:12px}
  .rank-row{grid-template-columns:56px minmax(0,1fr) 74px;gap:7px}
  .rank-value{font-size:11.5px}
  .search-btn span{display:none}
  .topbar{padding:0 13px}
}
@media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important;scroll-behavior:auto!important}}
@media print{
  .topbar,.sidebar,.to-top,.search-dialog,#readingProgress{display:none!important}
  body{background:#fff}
  .wrap{max-width:none;padding:0}
  .hero{border-radius:0;box-shadow:none;print-color-adjust:exact;-webkit-print-color-adjust:exact}
  .metrics{margin:14px 0 0}
  .layout{display:block;margin-top:16px}
  .article{border:0;box-shadow:none;padding:0;background:#fff}
  .summary,.figure,.hotspot-card,.deliverable,.scope-banner,.route{break-inside:avoid;print-color-adjust:exact;-webkit-print-color-adjust:exact}
}
`;

const clientJS = String.raw`
(function(){
  var progress=document.getElementById('readingProgress');
  var topBtn=document.getElementById('toTop');
  var links=Array.prototype.slice.call(document.querySelectorAll('.toc a'));
  var sections=Array.prototype.slice.call(document.querySelectorAll('.summary,.wiki-section'));
  function onScroll(){
    var h=document.documentElement;
    var max=h.scrollHeight-h.clientHeight;
    var pct=max>0?Math.min(100,Math.max(0,(h.scrollTop||document.body.scrollTop)/max*100)):0;
    progress.style.width=pct+'%';
    if((h.scrollTop||document.body.scrollTop)>500){topBtn.classList.add('show');}else{topBtn.classList.remove('show');}
    var pos=(h.scrollTop||document.body.scrollTop)+130;
    var cur=sections[0];
    for(var i=0;i<sections.length;i++){ if(sections[i].offsetTop<=pos) cur=sections[i]; }
    links.forEach(function(a){ a.classList.toggle('active', a.getAttribute('data-target')===cur.id); });
  }
  window.addEventListener('scroll',onScroll,{passive:true});
  window.addEventListener('resize',onScroll);
  onScroll();
  topBtn.addEventListener('click',function(){window.scrollTo({top:0,behavior:'smooth'});});

  var index=__SEARCH_INDEX__;
  var dialog=document.getElementById('searchDialog');
  var input=document.getElementById('searchInput');
  var results=document.getElementById('searchResults');
  var hint=document.getElementById('searchHint');
  function escHtml(s){return String(s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
  function openSearch(){
    if(dialog.showModal){ if(!dialog.open) dialog.showModal(); } else { dialog.setAttribute('open',''); }
    setTimeout(function(){input.focus();input.select();},20);
  }
  function closeSearch(){ if(dialog.close) dialog.close(); else dialog.removeAttribute('open'); }
  document.querySelectorAll('[data-search]').forEach(function(b){b.addEventListener('click',openSearch);});
  document.getElementById('closeSearch').addEventListener('click',closeSearch);
  dialog.addEventListener('click',function(e){ if(e.target===dialog) closeSearch(); });
  dialog.addEventListener('close',function(){ input.value=''; input.dispatchEvent(new Event('input')); });
  document.addEventListener('keydown',function(e){
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();openSearch();}
    else if(e.key==='Escape'&&dialog.open){closeSearch();}
  });
  function makeSnippet(text,q){
    var i=text.toLowerCase().indexOf(q);
    var start=Math.max(0,i-28), end=Math.min(text.length,Math.max(i+q.length+80,start+130));
    var prefix=start>0?'…':'', suffix=end<text.length?'…':'';
    if(i<0) return escHtml(text.slice(0,120))+suffix;
    var seg=text.slice(start,end);
    var before=seg.slice(0,i-start), match=seg.slice(i-start,i-start+q.length), after=seg.slice(i-start+q.length);
    return prefix+escHtml(before)+'<mark>'+escHtml(match)+'</mark>'+escHtml(after)+suffix;
  }
  input.addEventListener('input',function(){
    var q=input.value.trim().toLowerCase();
    if(!q){ results.innerHTML='<div class="search-empty">输入关键词，搜索本页的章节与段落。</div>'; hint.textContent='搜索本页全部文字'; return; }
    var hits=[];
    index.forEach(function(sec){
      var t=sec.text.toLowerCase();
      var count=0, pos=0;
      while((pos=t.indexOf(q,pos))!==-1){count++;pos+=q.length;if(count>20)break;}
      if(count) hits.push({sec:sec,count:count});
    });
    hint.textContent='找到 '+hits.length+' 个相关章节';
    if(!hits.length){ results.innerHTML='<div class="search-empty">没有找到“'+escHtml(input.value.trim())+'”，换个词试试。</div>'; return; }
    results.innerHTML=hits.map(function(h){
      var title=escHtml(h.sec.num+' · '+h.sec.title);
      return '<button type="button" class="search-result" data-id="'+h.sec.id+'"><b>'+title+' <span class="search-count">· '+h.count+' 处</span></b><span class="search-snippet">'+makeSnippet(h.sec.text,q)+'</span></button>';
    }).join('');
    results.querySelectorAll('.search-result').forEach(function(btn){
      btn.addEventListener('click',function(){
        var id=btn.getAttribute('data-id'); closeSearch();
        var el=document.getElementById(id);
        if(el){ el.scrollIntoView({behavior:'smooth',block:'start'}); el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); setTimeout(function(){el.classList.remove('flash');},1900); }
      });
    });
  });
})();
`.replace('__SEARCH_INDEX__', searchIndex);

const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(pageTitle)} · ${esc(siteTitle)}</title>
<meta name="description" content="Why 的推理工程实践笔记：MAGI-2 Preview 在蓝区昇腾服务器上的部署、功能验证与性能 Profile 分析。">
<meta name="author" content="Why">
<meta name="theme-color" content="#12283a">
<meta property="og:title" content="${esc(pageTitle)} · ${esc(siteTitle)}">
<meta property="og:description" content="114B 参数 MAGI-2 Preview 在 8×Ascend 950DT 上的部署验证与性能热点分析，Why 的实测笔记。">
<meta property="og:type" content="article">
<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='17' fill='%2312283a'/%3E%3Cpath d='M12 19l8 27 12-25 12 25 8-27' fill='none' stroke='%23ffd166' stroke-width='5' stroke-linecap='round' stroke-linejoin='round'/%3E%3Ccircle cx='51' cy='14' r='4' fill='%23ef6a2e'/%3E%3C/svg%3E">
<style>${css}</style>
</head>
<body>
<a class="skip" href="#article">跳到正文</a>
<div id="readingProgress"></div>
<header class="topbar">
  <a class="brand" href="#" aria-label="${esc(siteTitle)} 首页">
    <span class="brand-mark" aria-hidden="true">w<i></i></span>
    <span class="brand-name"><b>why</b>的wiki</span><span class="brand-divider">/</span><span class="brand-sub">Why 的实验笔记</span>
  </a>
  <div class="top-actions">
    <span class="top-chip"><i></i>个人笔记 · 公开分享</span>
    <button class="search-btn" type="button" data-search aria-label="搜索页面"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4.5 4.5" stroke-linecap="round"/></svg><span>搜索</span><kbd>Ctrl K</kbd></button>
  </div>
</header>
<div class="wrap">
  <section class="hero" aria-labelledby="page-title">
    <div class="hero-copy">
      <div class="hero-kicker">Why's Lab Notebook · Vol. 01</div>
      <h1 id="page-title"><span class="title-model">MAGI-2 Preview</span><span class="title-rest">昇腾部署、功能验证</span><span class="title-rest">与 Profile 分析</span></h1>
      <p class="hero-lead">我是 <strong>Why</strong>。这篇笔记记录我在蓝区昇腾服务器上，把约 114B 参数的 MAGI-2 Preview 从权重准备、容器配置一路跑到视频生成和 NPU Profile 的完整过程。配置口径、实测数字和优化判断，都在这里。</p>
      <div class="hero-byline">
        <span class="hero-avatar" aria-hidden="true">W</span>
        <div><b>Why · 推理工程实践笔记</b><small>${esc(dateRange)} · 蓝区昇腾服务器</small></div>
      </div>
      <div class="hero-meta">
        ${heroChips}
      </div>
    </div>
    <aside class="run-note" aria-label="本次运行速记卡">
      <div class="run-head"><span>RUN CARD</span><span>#MAGI–01</span></div>
      <div class="run-model">MAGI-2 Preview</div>
      <div class="run-sub">一次实测的速记卡 · 272p Preview</div>
      <div class="run-rows">
        <div class="run-row"><span>规模</span><span>约 114B · 激活约 6B</span></div>
        <div class="run-row"><span>算力</span><span>8 × Ascend 950DT</span></div>
        <div class="run-row"><span>采样</span><span>100 步 · seed 42 · BF16</span></div>
        <div class="run-row"><span>结果</span><span>视频 + 音频 · 10 秒</span></div>
      </div>
      <div class="run-stamps"><span class="stamp stamp-ok">HTTP 200</span><span class="stamp stamp-step">100 STEPS</span><span class="stamp stamp-seed">SEED 42</span><span class="stamp stamp-bf">BF16</span></div>
    </aside>
  </section>

  <section class="metrics" aria-label="关键实测指标">
    <div class="metric m-blue">
      <div class="metric-top"><span class="metric-label">MODEL · 参数规模</span><span class="metric-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 4.5 7.2v9.6L12 21l7.5-4.2V7.2L12 3Z"/><path d="M4.5 7.2 12 11.4l7.5-4.2M12 11.4V21"/></svg></span></div>
      <div class="metric-num">114B<small>参数</small></div><div class="metric-desc">MagiMoE 每 token 激活约 6B</div>
    </div>
    <div class="metric m-orange">
      <div class="metric-top"><span class="metric-label">BASELINE · 狐狸基线</span><span class="metric-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="13" r="7.5"/><path d="M12 9v4.3l2.7 1.6M9.5 2.5h5M12 2.5v3"/></svg></span></div>
      <div class="metric-num">227.68<small>秒</small></div><div class="metric-desc">首次 100 步推理 · 客户端总耗时</div>
    </div>
    <div class="metric m-teal">
      <div class="metric-top"><span class="metric-label">PROFILE · 采样诊断</span><span class="metric-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12h4l2.5-6 4.5 12 2.5-6H21"/></svg></span></div>
      <div class="metric-num">212.70<small>秒</small></div><div class="metric-desc">带 profiler · TIME_TOTAL 仅作诊断</div>
    </div>
    <div class="metric m-plum">
      <div class="metric-top"><span class="metric-label">HOTSPOT · 四卡合并</span><span class="metric-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 20v-7M10 20V5M16 20v-9M22 20V8"/></svg></span></div>
      <div class="metric-num">47.64<small>%</small></div><div class="metric-desc">向量 / 逐元素 / 类型转换算子累计占比</div>
    </div>
  </section>

  <section class="route" aria-label="实验路线总览">
    <div class="route-head"><span class="route-title">我的实验路线</span><span class="route-sub">从权重到热点，一条链路跑下来</span></div>
    <ol class="route-list">
        ${routeItems}
    </ol>
  </section>

  <div class="layout">
    <aside class="sidebar">
      <div class="author-card">
        <div class="author-head"><span class="author-avatar" aria-hidden="true">W</span><div><div class="author-name">Why</div><div class="author-role">INFERENCE ENGINEERING · 实践笔记</div></div></div>
        <p class="author-bio">记录我在蓝区昇腾服务器上的部署、实测与 Profile，也记下还没验证的部分。</p>
        <div class="author-meta"><span>FIELD NOTE / 01</span><b>2026.12.22</b></div>
      </div>
      <nav class="toc-card" aria-label="本页目录">
        <div class="toc-head"><span class="toc-title">ON THIS PAGE</span><span class="toc-total">本页目录</span></div>
        <div class="toc">
          ${tocLinks}
        </div>
      </nav>
      <div class="margin-note">
        <div class="margin-note-label">读之前，先看口径</div>
        <p>按 <kbd>Ctrl</kbd>+<kbd>K</kbd> 搜全页关键词。看数字时先分清：<b>227.68 s</b> 是未采集的首次基线，<b>212.70 s</b> 是带 profiler 的诊断值，两者不能直接对比成加速。</p>
      </div>
    </aside>

    <main class="article" id="article">
${articleSections}
      <aside class="scope-banner" aria-label="实测边界">
        <span class="scope-icon" aria-hidden="true">!</span>
        <div><b>这篇实测的边界</b><p>单请求 · 单 seed · 272p Preview；未采集输入形状、调用栈、内存快照；未验证 540p、I2V、1080p refiner 或多请求并发。这是功能验证与性能热点初探，不是正式精度 / 性能基准。</p></div>
      </aside>
      <div class="wiki-footer">
        <div><span class="footer-sign">— Why <b>·</b> 2026.12.22</span><span>${esc(siteTitle)} · MAGI-2 部署与 Profile 实践笔记</span><small>WRITTEN &amp; MEASURED BY WHY</small></div>
        <div style="text-align:right">公开静态页面 · 最后更新 2026-12-22<br>Made with curiosity &amp; a lot of logs.</div>
      </div>
    </main>
  </div>
</div>

<button class="to-top" id="toTop" type="button" aria-label="回到顶部" title="回到顶部">↑</button>
<dialog class="search-dialog" id="searchDialog" aria-label="搜索页面">
  <div class="search-head">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4.5 4.5" stroke-linecap="round"/></svg>
    <input id="searchInput" type="search" placeholder="搜索：Cast、MoE、212.703224、refiner…" autocomplete="off" aria-label="搜索关键词">
    <button type="button" class="close-search" id="closeSearch">Esc 关闭</button>
  </div>
  <div class="search-hint" id="searchHint">搜索本页全部文字</div>
  <div class="search-results" id="searchResults"><div class="search-empty">输入关键词，搜索本页的章节与段落。</div></div>
</dialog>

<script>${clientJS}</script>
</body>
</html>
`;

fs.writeFileSync(path.join(ROOT, 'index.html'), html, 'utf8');
console.log(`Built index.html (${Buffer.byteLength(html)} bytes, ${sectionData.length} sections)`);
