/**
 * 研究工作台 · 客户端面板
 *
 * 在 DSH 设置页里注册一个入口（settings.section），点开后是研究工作台的界面：
 * 左栏五个空间，主区列表，右侧详情。数据来自宿主注册的 /ssw/api/* 路由，
 * 全部读项目目录里的真实文件，没有示例数据。
 */
window.__ModuleLoader__.load({
  id: '@local/dsh-social-science-workbench',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useState, useEffect, useCallback } = React;

    const API = {
      projects: '/ssw/api/projects',
      project: '/ssw/api/project',
      source: '/ssw/api/source',
    };

    const SERIF = '"Noto Serif SC","Source Han Serif SC","Songti SC",Georgia,serif';

    const C = {
      ink: 'var(--dsw-alias-label-primary)',
      ink2: 'var(--dsw-alias-label-secondary)',
      ink3: 'color-mix(in srgb, var(--dsw-alias-label-secondary) 72%, transparent)',
      line: 'var(--dsw-alias-border-l1)',
      line2: 'color-mix(in srgb, var(--dsw-alias-border-l1) 55%, transparent)',
      layer: 'var(--dsw-alias-bg-layer-1)',
      base: 'var(--dsw-alias-bg-base)',
      ochre: '#8C5B3C',
      ochreSoft: 'color-mix(in srgb, #8C5B3C 12%, transparent)',
      ochreLine: 'color-mix(in srgb, #8C5B3C 38%, transparent)',
    };

    const S = {
      shell: {
        display: 'flex',
        flexDirection: 'column',
        gap: '14px',
        fontFamily: 'var(--dsw-alias-font-family, system-ui)',
        color: C.ink,
        fontSize: '12.5px',
      },
      head: { display: 'flex', alignItems: 'flex-end', gap: '14px', flexWrap: 'wrap' },
      kicker: {
        fontSize: '10px',
        letterSpacing: '.2em',
        textTransform: 'uppercase',
        color: C.ink3,
        marginBottom: '6px',
      },
      title: { fontFamily: SERIF, fontSize: '19px', fontWeight: 600, lineHeight: 1.35, color: C.ink },
      sub: { fontSize: '11.5px', color: C.ink3, marginTop: '3px' },
      select: {
        fontSize: '12px',
        padding: '5px 8px',
        borderRadius: '4px',
        border: '1px solid ' + C.line,
        background: C.layer,
        color: C.ink,
        minWidth: '210px',
      },
      btn: {
        fontSize: '11.5px',
        padding: '5px 10px',
        borderRadius: '3px',
        border: '1px solid ' + C.line,
        background: 'transparent',
        color: C.ink2,
        cursor: 'pointer',
        whiteSpace: 'nowrap',
      },
      body: {
        display: 'flex',
        gap: '0',
        border: '1px solid ' + C.line,
        borderRadius: '4px',
        background: C.base,
        overflow: 'hidden',
        minHeight: '460px',
      },
      nav: {
        flex: '0 0 156px',
        borderRight: '1px solid ' + C.line,
        background: C.layer,
        padding: '10px 0',
        display: 'flex',
        flexDirection: 'column',
      },
      navItem: {
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        padding: '8px 12px 8px 14px',
        fontSize: '12px',
        color: C.ink2,
        cursor: 'pointer',
        borderLeft: '2px solid transparent',
      },
      navOn: {
        color: C.ink,
        background: C.base,
        borderLeft: '2px solid ' + C.ochre,
        fontWeight: 500,
      },
      navCount: { marginLeft: 'auto', fontSize: '10.5px', color: C.ink3 },
      main: { flex: '1 1 auto', minWidth: 0, display: 'flex', flexDirection: 'column' },
      mainHead: {
        display: 'flex',
        alignItems: 'baseline',
        gap: '10px',
        padding: '14px 18px 10px',
        borderBottom: '1px solid ' + C.line2,
      },
      mainTitle: { fontFamily: SERIF, fontSize: '15px', fontWeight: 600 },
      mainNote: { fontSize: '11px', color: C.ink3, marginLeft: 'auto' },
      scroll: { overflow: 'auto', flex: '1 1 auto', padding: '4px 0 0' },
      table: { width: '100%', borderCollapse: 'collapse' },
      th: {
        textAlign: 'left',
        fontSize: '10px',
        letterSpacing: '.1em',
        fontWeight: 500,
        color: C.ink3,
        padding: '8px 18px',
        borderBottom: '1px solid ' + C.line2,
        whiteSpace: 'nowrap',
      },
      td: {
        fontSize: '11.5px',
        color: C.ink2,
        padding: '9px 18px',
        borderBottom: '1px solid ' + C.line2,
        verticalAlign: 'top',
      },
      tdName: { color: C.ink, fontWeight: 500 },
      row: { cursor: 'pointer' },
      rowOn: { background: C.ochreSoft },
      mono: { fontFamily: 'ui-monospace, Consolas, monospace', fontSize: '10.5px', color: C.ink3 },
      card: {
        border: '1px solid ' + C.line2,
        borderRadius: '4px',
        background: C.layer,
        padding: '11px 13px',
        margin: '10px 18px',
      },
      stats: { display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: '0', borderBottom: '1px solid ' + C.line2 },
      stat: { padding: '14px 18px', borderRight: '1px solid ' + C.line2 },
      statN: { fontFamily: SERIF, fontSize: '20px', fontWeight: 600, lineHeight: 1.2 },
      statT: { fontSize: '10.5px', color: C.ink3, marginTop: '3px' },
      side: {
        flex: '0 0 286px',
        borderLeft: '1px solid ' + C.line,
        background: C.layer,
        display: 'flex',
        flexDirection: 'column',
      },
      sideHead: {
        padding: '11px 14px',
        borderBottom: '1px solid ' + C.line2,
        fontSize: '11px',
        letterSpacing: '.08em',
        color: C.ink3,
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
      },
      sideBody: { padding: '12px 14px', overflow: 'auto', flex: '1 1 auto' },
      q: {
        fontFamily: SERIF,
        fontSize: '12.5px',
        lineHeight: 1.85,
        color: C.ink2,
        paddingLeft: '9px',
        borderLeft: '1px solid ' + C.line,
        marginBottom: '8px',
      },
      kv: { display: 'flex', justifyContent: 'space-between', gap: '10px', fontSize: '11px', color: C.ink3, padding: '3px 0' },
      kvb: { color: C.ink2, textAlign: 'right', overflowWrap: 'anywhere' },
      pre: {
        fontFamily: SERIF,
        fontSize: '12.5px',
        lineHeight: 1.95,
        color: C.ink2,
        whiteSpace: 'pre-wrap',
        overflowWrap: 'anywhere',
      },
      tag: {
        fontSize: '10px',
        padding: '1px 6px',
        borderRadius: '2px',
        color: C.ochre,
        background: C.ochreSoft,
        border: '1px solid ' + C.ochreLine,
        whiteSpace: 'nowrap',
      },
      bar: { height: '3px', background: C.line2, borderRadius: '2px', overflow: 'hidden', marginTop: '5px' },
      barIn: { height: '100%', background: C.ochre },
      err: {
        border: '1px solid var(--dsw-alias-state-error-primary, #a33)',
        borderRadius: '4px',
        padding: '9px 12px',
        fontSize: '11.5px',
        color: C.ink2,
        background: 'transparent',
      },
      empty: { padding: '40px 18px', textAlign: 'center', fontSize: '11.5px', color: C.ink3 },
    };

    function readJson(url) {
      return fetch(url, { cache: 'no-store' })
        .then((response) => (response.ok ? response.json() : { error: 'HTTP ' + response.status }))
        .catch((error) => ({ error: String((error && error.message) || error) }));
    }

    const qs = (params) =>
      '?' +
      Object.keys(params)
        .map((key) => key + '=' + encodeURIComponent(params[key]))
        .join('&');

    const at = (value) => String(value || '').replace('T', ' ').slice(0, 16);
    const short = (value, n) => {
      const text = String(value ?? '');
      return text.length > n ? text.slice(0, n) + '…' : text;
    };

    const NAV = [
      { key: 'overview', label: '概览', count: (d) => d.sources.length },
      { key: 'sources', label: '来源库', count: (d) => d.sources.length },
      { key: 'evidence', label: '证据链', count: (d) => d.evidence.length },
      { key: 'coding', label: '质性编码', count: (d) => d.codings.length },
      { key: 'theory', label: '理论', count: (d) => d.theories.length },
      { key: 'runs', label: '运行台账', count: (d) => d.runs.length },
    ];

    const STATUS_LABEL = { auto: '待审', accepted: '已接受', rejected: '已驳回' };

    function Stat(props) {
      return h(
        'div',
        { style: { ...S.stat, borderRight: props.last ? 'none' : S.stat.borderRight } },
        h('div', { style: S.statN }, props.value),
        h('div', { style: S.statT }, props.label),
      );
    }

    function KV(props) {
      return h('div', { style: S.kv }, h('span', null, props.k), h('span', { style: S.kvb }, props.v));
    }

    function Empty(props) {
      return h('div', { style: S.empty }, props.children);
    }

    function Overview(props) {
      const d = props.data;
      const accepted = d.codings.filter((c) => c.reviewer_status === 'accepted').length;
      return h(
        'div',
        { style: { display: 'flex', flexDirection: 'column', flex: '1 1 auto', minHeight: 0 } },
        h(
          'div',
          { style: S.stats },
          h(Stat, { value: d.sources.length, label: '来源' }),
          h(Stat, { value: d.evidence.length, label: '证据' }),
          h(Stat, { value: accepted + ' / ' + d.codings.length, label: '编码（已接受 / 全部）' }),
          h(Stat, { value: d.runs.length, label: '运行记录', last: true }),
        ),
        h(
          'div',
          { style: S.scroll },
          h('div', { style: { fontSize: '10px', letterSpacing: '.16em', color: C.ink3, margin: '12px 18px 4px' } }, '最近运行'),
          d.runs.length === 0
            ? h(Empty, null, '还没有运行记录。用工具跑一次分析就会出现在这里。')
            : h(
                'table',
                { style: S.table },
                h('thead', null, h('tr', null, ['方法', '状态', '时间', '输出'].map((t) => h('th', { key: t, style: S.th }, t)))),
                h(
                  'tbody',
                  null,
                  d.runs.map((run) =>
                    h(
                      'tr',
                      { key: run.run_id },
                      h('td', { style: { ...S.td, ...S.tdName } }, run.method_id || '—'),
                      h('td', { style: S.td }, h('span', { style: S.tag }, run.status || '—')),
                      h('td', { style: S.td }, at(run.created_at)),
                      h(
                        'td',
                        { style: S.td },
                        h('span', { style: S.mono }, JSON.stringify(run.outputs || {}).slice(0, 60)),
                      ),
                    ),
                  ),
                ),
              ),
        ),
      );
    }

    function Sources(props) {
      const { data, selected, onSelect } = props;
      if (!data.sources.length) return h(Empty, null, '还没有来源。用 ssw_source 导入一段文本或文件。');
      return h(
        'div',
        { style: S.scroll },
        h(
          'table',
          { style: S.table },
          h(
            'thead',
            null,
            h('tr', null, ['标题', '来源 ID', '哈希', '字节', '许可', '导入'].map((t) => h('th', { key: t, style: S.th }, t))),
          ),
          h(
            'tbody',
            null,
            data.sources.map((source) =>
              h(
                'tr',
                {
                  key: source.source_id,
                  style: { ...S.row, ...(selected === source.source_id ? S.rowOn : null) },
                  onClick: () => onSelect(source.source_id),
                },
                h('td', { style: { ...S.td, ...S.tdName } }, source.title),
                h('td', { style: S.td }, h('span', { style: S.mono }, source.source_id)),
                h('td', { style: S.td }, h('span', { style: S.mono }, (source.file_hash || '').slice(0, 10))),
                h('td', { style: S.td }, source.bytes),
                h('td', { style: S.td }, source.license || 'unknown'),
                h('td', { style: S.td }, at(source.created_at)),
              ),
            ),
          ),
        ),
      );
    }

    function Evidence(props) {
      const { data, selected, onSelect } = props;
      if (!data.evidence.length) return h(Empty, null, '还没有证据。证据必须带定位字符串，例如 page:12 或 chars:1804-1962。');
      return h(
        'div',
        { style: S.scroll },
        data.evidence.map((item) =>
          h(
            'div',
            {
              key: item.evidence_id,
              style: {
                ...S.card,
                ...(selected === item.evidence_id ? { borderLeft: '2px solid ' + C.ochre, borderColor: C.ochreLine } : null),
                cursor: 'pointer',
              },
              onClick: () => onSelect(item.evidence_id),
            },
            h('div', { style: S.q }, item.quote_or_span || '（未记录摘录）'),
            h(
              'div',
              { style: { display: 'flex', gap: '10px', alignItems: 'center', fontSize: '10.5px', color: C.ink3 } },
              h('span', { style: S.tag }, item.locator),
              h('span', { style: S.mono }, item.source_id),
              h('span', { style: { marginLeft: 'auto' } }, at(item.created_at)),
            ),
          ),
        ),
      );
    }

    function Coding(props) {
      const d = props.data;
      const codes = (d.codebook && d.codebook.codes) || [];
      const segments = d.segments || [];
      if (!codes.length) return h(Empty, null, '编码手册还是空的。用 ssw_code 的 set_codebook 先定义编码。');
      const countBy = (codeId, status) =>
        d.codings.filter((c) => c.code_id === codeId && (!status || c.reviewer_status === status)).length;
      return h(
        'div',
        { style: S.scroll },
        h(
          'div',
          { style: { ...S.mainNote, margin: '12px 18px 2px' } },
          segments.length + ' 个分段 · ' + d.codings.length + ' 条编码 · ' + d.codings.filter((c) => c.reviewer_status === 'auto').length + ' 条待审',
        ),
        codes.map((code) => {
          const total = countBy(code.code_id);
          const accepted = countBy(code.code_id, 'accepted');
          const ratio = segments.length ? Math.round((accepted / segments.length) * 100) : 0;
          return h(
            'div',
            { key: code.code_id, style: S.card },
            h(
              'div',
              { style: { display: 'flex', alignItems: 'baseline', gap: '8px' } },
              h('div', { style: { fontFamily: SERIF, fontSize: '13.5px', fontWeight: 600, color: C.ink } }, code.label || code.code_id),
              h('div', { style: S.mono }, code.code_id),
              h('div', { style: { marginLeft: 'auto', fontSize: '10.5px', color: C.ink3 } }, accepted + ' 接受 / ' + total + ' 命中'),
            ),
            h('div', { style: { fontSize: '11px', color: C.ink3, marginTop: '5px' } }, (code.terms || []).join('、')),
            h('div', { style: S.bar }, h('div', { style: { ...S.barIn, width: ratio + '%' } })),
            h('div', { style: { fontSize: '10px', color: C.ink3, marginTop: '4px' } }, '覆盖率 ' + ratio + '%（分母 ' + segments.length + ' 段）'),
          );
        }),
      );
    }

    function Theory(props) {
      const d = props.data;
      if (!d.theories.length) return h(Empty, null, '还没有登记理论。用 ssw_theory 的 add_theory 添加。');
      return h(
        'div',
        { style: S.scroll },
        d.theories.map((theory) =>
          h(
            'div',
            { key: theory.theory_id, style: S.card },
            h(
              'div',
              { style: { display: 'flex', alignItems: 'baseline', gap: '8px' } },
              h('div', { style: { fontFamily: SERIF, fontSize: '14px', fontWeight: 600, color: C.ink } }, theory.title),
              h('div', { style: S.mono }, theory.theory_id),
            ),
            h(
              'div',
              { style: { fontSize: '11px', color: C.ink3, marginTop: '5px' } },
              '概念：' + ((theory.concepts || []).join('、') || '—'),
            ),
            (theory.claims || []).slice(0, 3).map((claim) =>
              h(
                'div',
                { key: claim.claim_id, style: { fontSize: '11.5px', color: C.ink2, marginTop: '7px', paddingLeft: '9px', borderLeft: '1px solid ' + C.line } },
                claim.statement,
                h('span', { style: { ...S.mono, marginLeft: '6px' } }, claim.dimension + ' · 证据 ' + (claim.evidence_ids || []).length),
              ),
            ),
            h('div', { style: { fontSize: '10px', color: C.ink3, marginTop: '8px' } },
              '命题 ' + (theory.propositions || []).length + ' · 主张 ' + (theory.claims || []).length),
          ),
        ),
      );
    }

    function Runs(props) {
      const d = props.data;
      if (!d.runs.length) return h(Empty, null, '还没有运行记录。');
      return h(
        'div',
        { style: S.scroll },
        h(
          'table',
          { style: S.table },
          h('thead', null, h('tr', null, ['方法', '状态', '参数', '时间', '产物'].map((t) => h('th', { key: t, style: S.th }, t)))),
          h(
            'tbody',
            null,
            d.runs.map((run) =>
              h(
                'tr',
                { key: run.run_id },
                h('td', { style: { ...S.td, ...S.tdName } }, run.method_id || '—'),
                h('td', { style: S.td }, h('span', { style: S.tag }, run.status || '—')),
                h('td', { style: S.td }, h('span', { style: S.mono }, JSON.stringify(run.params || {}).slice(0, 40))),
                h('td', { style: S.td }, at(run.created_at)),
                h('td', { style: S.td }, run.artifact ? h('span', { style: S.mono }, short(String(run.artifact).split(/[\\/]/).pop(), 26)) : '—'),
              ),
            ),
          ),
        ),
      );
    }

    function Details(props) {
      const { data, view, selected, sourceText } = props;
      if (!data) return null;

      if (view === 'sources') {
        const source = data.sources.find((s) => s.source_id === selected) || data.sources[0];
        if (!source) return h('div', { style: S.sideBody }, h(Empty, null, '选择一条来源查看原文。'));
        return h(
          'div',
          { style: S.sideBody },
          h('div', { style: S.kicker }, '来源'),
          h('div', { style: { fontFamily: SERIF, fontSize: '14px', fontWeight: 600, marginBottom: '8px' } }, source.title),
          h(KV, { k: '来源 ID', v: source.source_id }),
          h(KV, { k: '内容哈希', v: (source.file_hash || '').slice(0, 16) + '…' }),
          h(KV, { k: '字符数', v: sourceText ? sourceText.chars : source.bytes + ' 字节' }),
          h(KV, { k: '许可', v: source.license || 'unknown' }),
          h(KV, { k: '版本', v: 'v' + source.version }),
          h('div', { style: { ...S.kicker, marginTop: '14px' } }, '原文'),
          h('div', { style: { ...S.pre, maxHeight: '260px', overflow: 'auto' } }, sourceText ? sourceText.text : '（读取中…）'),
          sourceText && sourceText.truncated ? h('div', { style: { fontSize: '10px', color: C.ink3, marginTop: '6px' } }, '已截断，仅显示前 40000 字。') : null,
        );
      }

      if (view === 'evidence') {
        const item = data.evidence.find((e) => e.evidence_id === selected) || data.evidence[0];
        if (!item) return h('div', { style: S.sideBody }, h(Empty, null, '选择一条证据。'));
        const source = data.sources.find((s) => s.source_id === item.source_id);
        return h(
          'div',
          { style: S.sideBody },
          h('div', { style: S.kicker }, '证据'),
          h('div', { style: S.q }, item.quote_or_span || '（未记录摘录）'),
          h(KV, { k: '证据 ID', v: item.evidence_id }),
          h(KV, { k: '定位', v: item.locator }),
          h(KV, { k: '来源', v: source ? source.title : item.source_id }),
          h(KV, { k: '登记时间', v: at(item.created_at) }),
        );
      }

      if (view === 'coding') {
        const accepted = data.codings.filter((c) => c.reviewer_status === 'accepted').length;
        const auto = data.codings.filter((c) => c.reviewer_status === 'auto').length;
        const rejected = data.codings.filter((c) => c.reviewer_status === 'rejected').length;
        return h(
          'div',
          { style: S.sideBody },
          h('div', { style: S.kicker }, '编码状态'),
          h(KV, { k: '分段', v: (data.segments || []).length }),
          h(KV, { k: '编码总数', v: data.codings.length }),
          h(KV, { k: '已接受', v: accepted }),
          h(KV, { k: '待审', v: auto }),
          h(KV, { k: '已驳回', v: rejected }),
          h('div', { style: { fontSize: '10.5px', color: C.ink3, marginTop: '12px', lineHeight: 1.8 } },
            '自动编码是词表匹配，只有人工接受后才计入结论。'),
        );
      }

      if (view === 'theory') {
        const theory = data.theories[0];
        if (!theory) return h('div', { style: S.sideBody }, h(Empty, null, '暂无理论。'));
        return h(
          'div',
          { style: S.sideBody },
          h('div', { style: S.kicker }, '理论'),
          h('div', { style: { fontFamily: SERIF, fontSize: '14px', fontWeight: 600 } }, theory.title),
          h('div', { style: { fontSize: '11px', color: C.ink3, marginTop: '6px', lineHeight: 1.8 } },
            (theory.assumptions || []).join('；') || '未记录前提。'),
          h('div', { style: { ...S.kicker, marginTop: '14px' } }, '命题'),
          (theory.propositions || []).length === 0
            ? h('div', { style: { fontSize: '11px', color: C.ink3 } }, '还没有命题。')
            : (theory.propositions || []).map((p) =>
                h('div', { key: p.proposition_id, style: S.q }, p.statement),
              ),
        );
      }

      const project = data.project || {};
      return h(
        'div',
        { style: S.sideBody },
        h('div', { style: S.kicker }, '项目'),
        h('div', { style: { fontFamily: SERIF, fontSize: '14px', fontWeight: 600 } }, project.title || '—'),
        h(KV, { k: '标识', v: project.project_id || '—' }),
        h(KV, { k: '修订', v: 'rev ' + (project.revision ?? '—') }),
        h(KV, { k: '更新', v: at(project.updated_at) }),
        h(KV, { k: '分段', v: (data.segments || []).length }),
        h('div', { style: { ...S.kicker, marginTop: '14px' } }, '口径'),
        h('div', { style: { fontSize: '10.5px', color: C.ink3, lineHeight: 1.85 } },
          '统计数字来自项目目录里的文件，不缓存、不估算。没有数据的空间显示为空，不用示例填充。'),
      );
    }

    function Panel() {
      const [list, setList] = useState(null);
      const [pid, setPid] = useState('');
      const [data, setData] = useState(null);
      const [view, setView] = useState('overview');
      const [selected, setSelected] = useState('');
      const [sourceText, setSourceText] = useState(null);
      const [error, setError] = useState('');
      const [busy, setBusy] = useState(true);

      const loadProjects = useCallback(() => {
        setBusy(true);
        readJson(API.projects).then((payload) => {
          setBusy(false);
          if (payload.error) {
            setError(payload.error);
            return;
          }
          setError('');
          setList(payload);
          if (!pid && payload.projects && payload.projects.length) setPid(payload.projects[0].project_id);
        });
      }, [pid]);

      useEffect(loadProjects, []);

      useEffect(() => {
        if (!pid) return;
        setBusy(true);
        readJson(API.project + qs({ project_id: pid })).then((payload) => {
          setBusy(false);
          if (payload.error) {
            setError(payload.error);
            return;
          }
          setError('');
          setData(payload);
          setSelected('');
          setSourceText(null);
        });
      }, [pid]);

      useEffect(() => {
        if (view !== 'sources' || !pid || !selected) return;
        setSourceText(null);
        readJson(API.source + qs({ project_id: pid, source_id: selected })).then((payload) => {
          if (!payload.error) setSourceText(payload);
        });
      }, [view, pid, selected]);

      const projects = (list && list.projects) || [];
      const counts = data
        ? { sources: data.sources.length, evidence: data.evidence.length, codings: data.codings.length, theories: data.theories.length, runs: data.runs.length }
        : { sources: 0, evidence: 0, codings: 0, theories: 0, runs: 0 };

      const viewNode = (() => {
        if (!data) return h(Empty, null, busy ? '读取项目…' : '没有可显示的项目。先用 ssw_project 建一个。');
        if (view === 'sources') return h(Sources, { data, selected, onSelect: (id) => { setSelected(id); } });
        if (view === 'evidence') return h(Evidence, { data, selected, onSelect: (id) => setSelected(id) });
        if (view === 'coding') return h(Coding, { data });
        if (view === 'theory') return h(Theory, { data });
        if (view === 'runs') return h(Runs, { data });
        return h(Overview, { data });
      })();

      return h(
        'div',
        { style: S.shell },
        h(
          'div',
          { style: S.head },
          h(
            'div',
            { style: { flex: '1 1 auto', minWidth: 0 } },
            h('div', { style: S.kicker }, 'Research workbench'),
            h('div', { style: S.title }, '哲学社会科学研究工作台'),
            h('div', { style: S.sub }, '五个空间共用一个项目目录；下面每一项都直接读自项目文件。'),
          ),
          h(
            'div',
            { style: { display: 'flex', alignItems: 'center', gap: '8px' } },
            h(
              'select',
              {
                style: S.select,
                value: pid,
                onChange: (event) => setPid(event.target.value),
              },
              projects.length === 0 ? h('option', { value: '' }, '（暂无项目）') : null,
              projects.map((p) => h('option', { key: p.project_id, value: p.project_id }, p.title + ' · ' + p.project_id)),
            ),
            h('button', { style: S.btn, onClick: loadProjects }, busy ? '读取中' : '刷新'),
          ),
        ),

        error ? h('div', { style: S.err }, '取数失败：' + error) : null,

        h(
          'div',
          { style: S.body },
          h(
            'div',
            { style: S.nav },
            NAV.map((item) =>
              h(
                'div',
                {
                  key: item.key,
                  style: { ...S.navItem, ...(view === item.key ? S.navOn : null) },
                  onClick: () => setView(item.key),
                },
                h('span', null, item.label),
                h('span', { style: S.navCount }, counts[item.key] ?? ''),
              ),
            ),
          ),
          h(
            'div',
            { style: S.main },
            h(
              'div',
              { style: S.mainHead },
              h('div', { style: S.mainTitle }, (NAV.find((n) => n.key === view) || NAV[0]).label),
              h('div', { style: S.mainNote },
                data ? 'rev ' + (data.project.revision ?? '—') + ' · 更新 ' + at(data.project.updated_at) : ''),
            ),
            viewNode,
          ),
          h(
            'div',
            { style: S.side },
            h('div', { style: S.sideHead }, '详情'),
            h(Details, { data, view, selected, sourceText }),
          ),
        ),
      );
    }

    function apply(ctx) {
      ctx.slots.inject('settings.section', () =>
        ctx.slots.register(
          { name: 'settings.section', id: 'social-science-workbench', order: 22, label: () => '研究工作台' },
          Panel,
        ),
      );
    }

    return { inject: ['slots'], apply };
  },
});
