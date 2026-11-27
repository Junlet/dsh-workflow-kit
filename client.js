/**
 * dsh-workflow-kit — Client half.
 *
 * Two self-contained features ship in one bundle:
 *   • turn-prompt   — composer control that injects a per-turn instruction
 *   • session-link  — task-board cards and the session row link to each other
 *
 * Each feature's original bundle is inlined verbatim. Their load() calls are
 * captured with a temporary loader so the factories can be composed here,
 * which keeps the feature code byte-identical to its own release.
 */
window.__ModuleLoader__.load({
  id: 'dsh-workflow-kit',
  factory(require) {
    const captured = []
    const realLoader = window.__ModuleLoader__
    window.__ModuleLoader__ = {
      load(entry) { captured.push(entry) },
    }
    try {
/* ==================== turn-prompt/client.js ==================== */
      window.__ModuleLoader__.load({
        id: 'dsh-turn-prompt',
        factory(require) {
          const React = require('react');
          const h = React.createElement;
          const { useCallback, useEffect, useMemo, useRef, useState } = React;

          let createPortal = null;
          try {
            const dom = require('react-dom');
            if (dom && typeof dom.createPortal === 'function') createPortal = dom.createPortal;
          } catch {
            // Without react-dom the panel renders inline; the selection still works.
          }

          /** Locale namespace the panel text is contributed under. */
          const NS = 'turn-prompt';
          const STORAGE_KEY = 'dsh-turn-prompt:sets:v1';
          const ROUTE = { arm: 'api/turn-prompt.arm', state: 'api/turn-prompt.state' };

          const zh = {
            'trigger.default': '提示词',
            'trigger.hint': '本轮提示词',
            'panel.title': '本轮提示词',
            'panel.manage': '管理',
            'panel.back': '返回',
            'panel.default': '默认（不附加提示词）',
            'panel.defaultHint': '每轮结束后自动回到这里',
            'panel.activeHint': '本轮生效：从现在起到本轮结束，发给模型的本轮提示词包含这套内容。',
            'panel.empty': '还没有自定义提示词，用「新增」加一套。',
            'panel.add': '新增',
            'panel.reset': '恢复默认',
            'panel.delete': '删除',
            'panel.name': '名称',
            'panel.text': '提示词内容',
            'panel.textPlaceholder': '写给模型的补充要求，发送前自动加入本轮提示词。',
            'panel.added': '新提示词',
            'panel.failed': '宿主机没有接受这次选择',
            'panel.noSession': '这个会话还没准备好',
          };

          const en = {
            'trigger.default': 'Prompt',
            'trigger.hint': 'Turn prompt',
            'panel.title': 'Turn prompt',
            'panel.manage': 'Manage',
            'panel.back': 'Back',
            'panel.default': 'Default (no extra prompt)',
            'panel.defaultHint': 'Returns here when the turn ends',
            'panel.activeHint': 'Active for this turn: the prompt sent to the model carries this text until the turn ends.',
            'panel.empty': 'No custom prompts yet. Use Add to create one.',
            'panel.add': 'Add',
            'panel.reset': 'Restore defaults',
            'panel.delete': 'Delete',
            'panel.name': 'Name',
            'panel.text': 'Prompt text',
            'panel.textPlaceholder': 'Extra instructions added to this turn’s prompt before sending.',
            'panel.added': 'New prompt',
            'panel.failed': 'The Host did not accept the selection',
            'panel.noSession': 'This Session is not ready',
          };

          /** Shipped prompt sets; names and bodies follow the interface language. */
          const DEFAULT_SETS = [
            {
              id: 'concise',
              title: { zh: '简洁作答', en: 'Concise answers' },
              text: {
                zh: '请尽量精简地回答：先给结论，再列必要的理由或步骤。不要复述我的问题，不要重复已经确认过的信息。',
                en: 'Answer as briefly as you can: the conclusion first, then only the reasoning or steps it needs. Do not restate the question or repeat confirmed facts.',
              },
            },
            {
              id: 'examine',
              title: { zh: '先审后答', en: 'Examine first' },
              text: {
                zh: '回答之前先检查前提：列出你依赖的关键假设，指出可能出错的地方与反例，并标出不确定之处；确认无误后再给出结论。',
                en: 'Before answering, examine the premises: list the key assumptions you rely on, name what could be wrong and any counterexamples, and flag what is uncertain. Give the conclusion once that holds up.',
              },
            },
            {
              id: 'code',
              title: { zh: '代码严谨', en: 'Careful code' },
              text: {
                zh: '涉及代码时：给出可直接运行的完整片段，标明语言与依赖，说明关键取舍与边界条件。不要省略错误处理和必要的导入。',
                en: 'Where code is involved: give complete, runnable snippets, name the language and dependencies, and state the key tradeoffs and edge cases. Keep error handling and necessary imports.',
              },
            },
          ];

          /**
           * Pick the interface language from the document.
           * @returns 'zh' or 'en'.
           */
          function detectLanguage() {
            let raw = '';
            try {
              raw = (typeof document !== 'undefined' && document.documentElement.lang) || '';
              if (raw === '' && typeof navigator !== 'undefined') raw = navigator.language || '';
            } catch {
              raw = '';
            }
            return /^zh/i.test(raw) ? 'zh' : 'en';
          }

          const LANGUAGE = detectLanguage();
          const DICTIONARY = LANGUAGE === 'zh' ? zh : en;

          /**
           * Resolve one interface string.
           * @param key - dictionary key.
           * @returns localized text.
           */
          function tr(key) {
            return DICTIONARY[key] ?? en[key] ?? key;
          }

          /**
           * Build the shipped defaults for this language.
           * @returns prompt sets.
           */
          function defaultSets() {
            return DEFAULT_SETS.map(set => ({ id: set.id, title: set.title[LANGUAGE] ?? set.title.en, text: set.text[LANGUAGE] ?? set.text.en }));
          }

          /**
           * Read the stored prompt sets.
           * @returns prompt sets, falling back to the shipped defaults.
           */
          function readSets() {
            try {
              const raw = window.localStorage.getItem(STORAGE_KEY);
              if (raw !== null) {
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed)) {
                  const sets = [];
                  for (const entry of parsed) {
                    if (entry === null || typeof entry !== 'object') continue;
                    const title = typeof entry.title === 'string' ? entry.title : '';
                    const text = typeof entry.text === 'string' ? entry.text : '';
                    sets.push({ id: typeof entry.id === 'string' && entry.id !== '' ? entry.id : `set-${sets.length + 1}`, title, text });
                  }
                  return sets;
                }
              }
            } catch {
              // Unreadable storage falls back to the shipped defaults.
            }
            return defaultSets();
          }

          /**
           * Persist prompt sets; a full or blocked store keeps the session working.
           * @param sets - prompt sets to store.
           */
          function writeSets(sets) {
            try {
              window.localStorage.setItem(STORAGE_KEY, JSON.stringify(sets));
            } catch {
              // Storage is a convenience here, never the source of truth for the turn.
            }
          }

          /**
           * Call one bridge route, resolving the base prefix once.
           * @param path - route path without a leading slash.
           * @param body - JSON body.
           * @returns the parsed response.
           */
          async function bridge(path, body) {
            const response = await fetch(path, {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify(body),
              credentials: 'same-origin',
            });
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            return await response.json();
          }

          /**
           * Mount the panel outside the clipped composer; without a portal the panel
           * still renders in place, which keeps the selection usable.
           * @param node - panel element.
           * @returns the mounted element.
           */
          const mountPanel = node =>
            createPortal === null ? h('span', { style: { display: 'contents' } }, node) : createPortal(node, document.body);

          const buttonStyle = {
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            height: '28px',
            maxWidth: '100%',
            padding: '0 8px',
            border: '0',
            borderRadius: 'var(--dsw-radius-sm)',
            background: 'transparent',
            color: 'var(--dsw-alias-label-secondary)',
            font: 'inherit',
            fontSize: '12px',
            lineHeight: '20px',
            cursor: 'pointer',
            whiteSpace: 'nowrap',
          };

          const rowStyle = {
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            width: '100%',
            padding: '7px 10px',
            border: '0',
            borderRadius: 'var(--dsw-radius-sm)',
            background: 'transparent',
            color: 'var(--dsw-alias-label-primary)',
            font: 'inherit',
            fontSize: '13px',
            lineHeight: '18px',
            textAlign: 'left',
            cursor: 'pointer',
          };

          const fieldStyle = {
            width: '100%',
            boxSizing: 'border-box',
            border: '0.5px solid var(--dsw-alias-border-l1)',
            borderRadius: 'var(--dsw-radius-sm)',
            background: 'transparent',
            color: 'var(--dsw-alias-label-primary)',
            font: 'inherit',
            fontSize: '12px',
            lineHeight: '18px',
            padding: '5px 7px',
          };

          /**
           * The composer accessory: one control that picks this turn's prompt set.
           * @param props - Session-scoped slot props.
           * @returns the trigger and, while open, its panel.
           */
          function TurnPrompt(props) {
            const sessionId = props?.sessionId ?? props?.session?.sessionId ?? props?.session?.id ?? null;
            const [sets, setSets] = useState(readSets);
            const [armed, setArmed] = useState(null);
            const [open, setOpen] = useState(false);
            const [managing, setManaging] = useState(false);
            const [rect, setRect] = useState(null);
            const [failure, setFailure] = useState('');
            const triggerRef = useRef(null);
            const panelRef = useRef(null);

            // Mirror the Host: a page reload or another tab may hold the arm.
            useEffect(() => {
              if (sessionId === null) return undefined;
              let live = true;
              bridge(ROUTE.state, { sessionId }).then(
                state => {
                  if (live && state?.armed) setArmed({ id: String(state.id ?? ''), title: String(state.title ?? '') });
                },
                () => {},
              );
              return () => {
                live = false;
              };
            }, [sessionId]);

            // The Host retires the arm at the end of the turn; follow it back to default.
            useEffect(() => {
              if (sessionId === null || armed === null) return undefined;
              let live = true;
              const timer = window.setInterval(() => {
                bridge(ROUTE.state, { sessionId }).then(
                  state => {
                    if (live && state?.armed !== true) setArmed(null);
                  },
                  () => {},
                );
              }, 2000);
              return () => {
                live = false;
                window.clearInterval(timer);
              };
            }, [sessionId, armed]);

            const close = useCallback(() => {
              setOpen(false);
              setManaging(false);
              triggerRef.current?.focus?.();
            }, []);

            // Dismissal: outside press, Escape, or a viewport change that moves the trigger.
            useEffect(() => {
              if (!open) return undefined;
              const onPointerDown = event => {
                const target = event.target;
                if (panelRef.current?.contains(target) === true) return;
                if (triggerRef.current?.contains(target) === true) return;
                setOpen(false);
                setManaging(false);
              };
              const onKeyDown = event => {
                if (event.key !== 'Escape') return;
                event.stopPropagation();
                setOpen(false);
                setManaging(false);
                triggerRef.current?.focus?.();
              };
              const onMove = () => {
                const element = triggerRef.current;
                if (element !== null) setRect(element.getBoundingClientRect());
              };
              document.addEventListener('mousedown', onPointerDown, true);
              document.addEventListener('keydown', onKeyDown, true);
              window.addEventListener('resize', onMove);
              window.addEventListener('scroll', onMove, true);
              return () => {
                document.removeEventListener('mousedown', onPointerDown, true);
                document.removeEventListener('keydown', onKeyDown, true);
                window.removeEventListener('resize', onMove);
                window.removeEventListener('scroll', onMove, true);
              };
            }, [open]);

            const toggle = () => {
              if (open) {
                close();
                return;
              }
              const element = triggerRef.current;
              if (element !== null) setRect(element.getBoundingClientRect());
              setFailure('');
              setOpen(true);
            };

            /**
             * Arm one set for this Session, or clear the arm with `null`.
             * @param entry - prompt set, or null for the default.
             */
            const choose = async entry => {
              if (sessionId === null) return;
              setArmed(entry === null ? null : { id: entry.id, title: entry.title });
              setOpen(false);
              setManaging(false);
              setFailure('');
              try {
                await bridge(ROUTE.arm, entry === null
                  ? { sessionId, id: '', title: '', text: '' }
                  : { sessionId, id: entry.id, title: entry.title, text: entry.text });
              } catch {
                setFailure(tr('panel.failed'));
              }
            };

            const persist = next => {
              setSets(next);
              writeSets(next);
            };

            const updateSet = (id, patch) => {
              persist(sets.map(set => (set.id === id ? { ...set, ...patch } : set)));
            };

            const addSet = () => {
              const id = `custom-${Date.now().toString(36)}`;
              persist([...sets, { id, title: tr('panel.added'), text: '' }]);
            };

            const removeSet = id => {
              const next = sets.filter(set => set.id !== id);
              persist(next);
              if (armed !== null && armed.id === id) void choose(null);
            };

            const resetSets = () => persist(defaultSets());

            const armedTitle = armed === null ? '' : armed.title !== '' ? armed.title : armed.id;
            const label = armedTitle !== '' ? armedTitle : tr('trigger.default');
            const triggerStyle = {
              ...buttonStyle,
              color: armedTitle !== '' ? 'var(--dsw-alias-state-business-primary)' : 'var(--dsw-alias-label-secondary)',
              maxWidth: '180px',
            };

            let panel = null;
            if (open && rect !== null) {
              const width = Math.min(340, Math.max(240, window.innerWidth - 16));
              const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
              const bottom = Math.max(8, window.innerHeight - rect.top + 8);
              panel = mountPanel(
                h(
                  'div',
                  {
                    ref: panelRef,
                    role: 'dialog',
                    'aria-label': tr('panel.title'),
                    'data-dsh-turn-prompt': 'panel',
                    style: {
                      position: 'fixed',
                      zIndex: 2147483000,
                      left: `${left}px`,
                      bottom: `${bottom}px`,
                      width: `${width}px`,
                      boxSizing: 'border-box',
                      padding: '6px',
                      border: '0.5px solid var(--dsw-alias-border-l2)',
                      borderRadius: 'var(--dsw-radius-lg)',
                      background: 'var(--dsw-alias-bg-layer-1)',
                      color: 'var(--dsw-alias-label-primary)',
                      font: 'inherit',
                      fontSize: '13px',
                      display: 'flex',
                      flexDirection: 'column',
                      maxHeight: 'min(72vh, 540px)',
                    },
                  },
                  h(
                    'div',
                    { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', padding: '4px 6px 6px' } },
                    h('span', { style: { fontSize: '12px', fontWeight: 500 } }, tr('panel.title')),
                    h(
                      'button',
                      {
                        type: 'button',
                        onClick: () => setManaging(value => !value),
                        style: { ...buttonStyle, height: '22px', padding: '0 6px', cursor: 'pointer' },
                      },
                      managing ? tr('panel.back') : tr('panel.manage'),
                    ),
                  ),
                  managing
                    ? h(
                        'div',
                        { style: { flex: '1 1 auto', minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '8px', padding: '0 4px' } },
                        sets.length === 0
                          ? h('span', { style: { padding: '6px 2px', color: 'var(--dsw-alias-label-tertiary)', fontSize: '12px' } }, tr('panel.empty'))
                          : null,
                        ...sets.map(set =>
                          h(
                            'div',
                            { key: set.id, style: { display: 'flex', flexDirection: 'column', gap: '4px' } },
                            h('input', {
                              value: set.title,
                              'aria-label': tr('panel.name'),
                              placeholder: tr('panel.name'),
                              onChange: event => updateSet(set.id, { title: event.target.value }),
                              style: fieldStyle,
                            }),
                            h('textarea', {
                              value: set.text,
                              'aria-label': tr('panel.text'),
                              placeholder: tr('panel.textPlaceholder'),
                              rows: 3,
                              onChange: event => updateSet(set.id, { text: event.target.value }),
                              style: { ...fieldStyle, resize: 'vertical', minHeight: '54px' },
                            }),
                            h(
                              'button',
                              {
                                type: 'button',
                                onClick: () => removeSet(set.id),
                                style: { ...buttonStyle, alignSelf: 'flex-end', height: '22px', fontSize: '12px', color: 'var(--dsw-alias-label-tertiary)' },
                              },
                              tr('panel.delete'),
                            ),
                          ),
                        ),
                      )
                    : h(
                        'div',
                        { role: 'listbox', 'aria-label': tr('panel.title'), style: { flex: '1 1 auto', minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '1px', padding: '0 4px' } },
                        h(
                          'button',
                          {
                            type: 'button',
                            role: 'option',
                            'aria-selected': armed === null,
                            onClick: () => void choose(null),
                            style: { ...rowStyle, color: armed === null ? 'var(--dsw-alias-label-primary)' : 'var(--dsw-alias-label-secondary)' },
                          },
                          h('span', { style: { flex: '1 1 auto', minWidth: 0 } }, tr('panel.default')),
                          armed === null ? h('span', { style: { color: 'var(--dsw-alias-state-business-primary)', fontSize: '12px' } }, '✓') : null,
                        ),
                        ...sets.map(set =>
                          h(
                            'button',
                            {
                              key: set.id,
                              type: 'button',
                              role: 'option',
                              'aria-selected': armed !== null && armed.id === set.id,
                              title: set.text.slice(0, 400),
                              onClick: () => void choose(set),
                              style: {
                                ...rowStyle,
                                background: armed !== null && armed.id === set.id ? 'var(--dsw-alias-interactive-bg-hover)' : 'transparent',
                              },
                            },
                            h('span', { style: { flex: '1 1 auto', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, set.title !== '' ? set.title : set.text.slice(0, 40)),
                            armed !== null && armed.id === set.id
                              ? h('span', { style: { color: 'var(--dsw-alias-state-business-primary)', fontSize: '12px' } }, '✓')
                              : null,
                          ),
                        ),
                      ),
                  h(
                    'div',
                    {
                      style: {
                        flex: '0 0 auto',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '8px 4px 2px',
                        color: 'var(--dsw-alias-label-tertiary)',
                        fontSize: '11px',
                        lineHeight: '16px',
                      },
                    },
                    managing
                      ? h(
                          React.Fragment,
                          null,
                          h(
                            'button',
                            { type: 'button', onClick: addSet, style: { ...buttonStyle, height: '24px', color: 'var(--dsw-alias-state-business-primary)' } },
                            tr('panel.add'),
                          ),
                          h(
                            'button',
                            { type: 'button', onClick: resetSets, style: { ...buttonStyle, height: '24px', color: 'var(--dsw-alias-label-tertiary)' } },
                            tr('panel.reset'),
                          ),
                        )
                      : h('span', { role: 'status' }, failure !== '' ? failure : armed === null ? tr('panel.defaultHint') : tr('panel.activeHint')),
                  ),
                ),
              );
            }

            return h(
              React.Fragment,
              null,
              h(
                'button',
                {
                  ref: triggerRef,
                  type: 'button',
                  'data-dsh-turn-prompt': 'trigger',
                  'data-armed': armed === null ? 'false' : 'true',
                  'aria-haspopup': 'dialog',
                  'aria-expanded': open,
                  'aria-label': armedTitle === '' ? tr('trigger.hint') : `${tr('trigger.hint')}: ${armedTitle}`,
                  title: sessionId === null ? tr('panel.noSession') : tr('trigger.hint'),
                  onClick: toggle,
                  style: triggerStyle,
                },
                h(
                  'svg',
                  { width: 14, height: 14, viewBox: '0 0 16 16', 'aria-hidden': true, style: { display: 'block', flex: 'none' } },
                  h('path', {
                    d: 'M2.75 3.75h10.5M2.75 8h6.5M2.75 12.25h8.5',
                    fill: 'none',
                    stroke: 'currentColor',
                    strokeWidth: 1.4,
                    strokeLinecap: 'round',
                  }),
                ),
                h('span', { style: { overflow: 'hidden', textOverflow: 'ellipsis' } }, label),
              ),
              panel,
            );
          }

          return {
            inject: ['slots'],
            apply(ctx) {
              let localeReady = false;
              try {
                const locale = ctx.get('locale');
                if (locale !== undefined && locale !== null && typeof locale.register === 'function') {
                  locale.register(NS, { zh, en });
                  localeReady = true;
                }
              } catch {
                // Without the locale service the panel falls back to its own dictionary.
              }
              ctx.effect(() =>
                ctx.slots.inject('conversation.input.left', () =>
                  ctx.slots.register(
                    {
                      name: 'conversation.input.left',
                      id: 'dsh-turn-prompt',
                      order: 20,
                      label: () => 'dsh-turn-prompt',
                      ...(localeReady ? { locale: NS } : {}),
                    },
                    TurnPrompt,
                  ),
                ),
              );
            },
          };
        },
      });
/* ==================== session-link/client.js ==================== */
      window.__ModuleLoader__.load({
        id: 'dsh-task-board-session-link',
        factory(require) {
          const React = require('react');
          const h = React.createElement;
          const { useCallback, useEffect, useMemo, useState } = React;

          /** Stable extension id; matches the Host half and keys the card payload. */
          const EXTENSION_ID = 'session-link';
          /** The board's center-column panel id, so a created card can be shown at once. */
          const BOARD_PANEL = 'task-board';

          const zh = {
            'menu.add': '添加到任务看板',
            'menu.added': '已添加到任务看板',
            'menu.failed': '添加失败：任务看板未就绪',
            'badge.label': '会话',
            'badge.title': '打开关联的会话',
            'detail.title': '关联会话',
            'detail.none': '这张卡还没有关联会话。',
            'detail.open': '打开会话',
            'detail.unlink': '解除关联',
            'detail.choose': '关联会话…',
            'detail.chooseOther': '改为其他会话',
            'detail.search': '搜索会话标题或 ID',
            'detail.empty': '没有匹配的会话',
            'detail.cancel': '取消',
            'detail.failed': '操作失败，请看控制台',
            'detail.link': '关联',
            'detail.running': '运行中',
            'detail.note': '关联只记在卡片上，不改动会话本身。',
            'card.description': '来自会话 {id}。点卡片上的「会话」徽标回到原对话。',
            'card.prompt': '继续会话「{title}」的上下文。',
            'card.untitled': '未命名会话',
          };

          const en = {
            'menu.add': 'Add to task board',
            'menu.added': 'Added to the task board',
            'menu.failed': 'Could not add: the task board is not ready',
            'badge.label': 'Session',
            'badge.title': 'Open the linked Session',
            'detail.title': 'Linked Session',
            'detail.none': 'This card has no linked Session yet.',
            'detail.open': 'Open Session',
            'detail.unlink': 'Unlink',
            'detail.choose': 'Link a Session…',
            'detail.chooseOther': 'Link a different Session',
            'detail.search': 'Search Session title or ID',
            'detail.empty': 'No matching Session',
            'detail.cancel': 'Cancel',
            'detail.failed': 'The action failed; see the console',
            'detail.link': 'Link',
            'detail.running': 'running',
            'detail.note': 'The link lives on the card only; the Session itself is untouched.',
            'card.description': 'Linked to Session {id}. Use the card’s session badge to jump back.',
            'card.prompt': 'Continue the conversation “{title}”.',
            'card.untitled': 'Untitled Session',
          };

          /**
           * Pick the interface language from the document.
           * @returns 'zh' or 'en'.
           */
          function detectLanguage() {
            let raw = '';
            try {
              raw = (typeof document !== 'undefined' && document.documentElement.lang) || '';
              if (raw === '' && typeof navigator !== 'undefined') raw = navigator.language || '';
            } catch {
              raw = '';
            }
            return /^zh/i.test(raw) ? 'zh' : 'en';
          }

          const LANGUAGE = detectLanguage();
          const DICTIONARY = LANGUAGE === 'zh' ? zh : en;

          /**
           * Resolve one interface string, substituting `{name}` placeholders.
           * @param key - dictionary key.
           * @param vars - replacement values.
           * @returns localized text.
           */
          function tr(key, vars) {
            const template = DICTIONARY[key] ?? en[key] ?? key;
            if (vars === undefined) return template;
            return String(template).replace(/\{(\w+)\}/g, (whole, name) =>
              vars[name] === undefined ? whole : String(vars[name]),
            );
          }

          /**
           * Read a service without throwing when it is absent.
           * @param ctx - client context.
           * @param name - service name.
           * @returns the service, or undefined.
           */
          function service(ctx, name) {
            try {
              return ctx.get(name);
            } catch {
              return undefined;
            }
          }

          /** The board's browser-half capability face, when the board is loaded. */
          const boardOf = ctx => service(ctx, 'taskBoard');

          /**
           * Read this extension's payload off one card.
           * @param task - the board's task record.
           * @returns `{ sessionId, title }` when a Session is linked, otherwise null.
           */
          function linkOf(task) {
            const payload = task?.integrations?.[EXTENSION_ID];
            if (payload === null || typeof payload !== 'object') return null;
            const sessionId = typeof payload.sessionId === 'string' ? payload.sessionId.trim() : '';
            if (sessionId.length === 0) return null;
            const title = typeof payload.title === 'string' ? payload.title : '';
            return { sessionId, title };
          }

          /**
           * Show one Session: leave the board panel, then select the Session.
           * @param ctx - client context.
           * @param sessionId - Session to display.
           */
          function openSession(ctx, sessionId) {
            const layout = service(ctx, 'layout');
            try {
              layout?.selectPanel?.(null);
            } catch {
              // A layout without the board panel still navigates below.
            }
            try {
              ctx.get('uiWorkspace')?.openSession(sessionId);
            } catch (error) {
              console.warn('[task-board-session-link] could not open the Session:', error);
            }
          }

          /**
           * Resolve the board's browser-half face, loading it when this page has not
           * opened the board yet: the board publishes that face only after its own
           * browser half is activated, so the first action from a fresh page opens
           * the board panel and waits for the service instead of failing.
           * @param ctx - client context.
           * @param timeoutMs - longest wait for the lazily loaded face.
           * @returns the face, or undefined when the board is absent.
           */
          async function ensureBoardFace(ctx, timeoutMs = 3000) {
            const current = boardOf(ctx);
            if (current !== undefined && typeof current.dispatch === 'function') return current;
            try {
              service(ctx, 'layout')?.selectPanel?.(BOARD_PANEL);
            } catch {
              // A layout without the board panel still lets the face load below.
            }
            const deadline = Date.now() + timeoutMs;
            while (Date.now() < deadline) {
              await new Promise(resolve => {
                try {
                  window.setTimeout(resolve, 100);
                } catch {
                  resolve();
                }
              });
              const face = boardOf(ctx);
              if (face !== undefined && typeof face.dispatch === 'function') return face;
            }
            return undefined;
          }

          /**
           * Dispatch one action to this plugin's Host half through the board's channel.
           * @param ctx - client context.
           * @param action - provider action name.
           * @param payload - action payload.
           * @returns the routed action result.
           */
          async function dispatchAction(ctx, action, payload) {
            const face = await ensureBoardFace(ctx);
            if (face === undefined) {
              console.warn('[task-board-session-link] the task board service is not available on this page');
              throw new Error('the task board is not available');
            }
            let accepted;
            try {
              accepted = await face.dispatch({ extensionId: EXTENSION_ID, action, payload });
            } catch (error) {
              console.warn('[task-board-session-link] the board action threw:', error);
              throw error;
            }
            if (accepted === false) {
              console.warn('[task-board-session-link] the board refused the action:', action);
              throw new Error('the task board refused the action');
            }
            return accepted;
          }

          /**
           * Read the Session catalog rows the picker lists.
           * @param ctx - client context.
           * @returns newest-first Session rows.
           */
          function readSessions(ctx) {
            const sessions = service(ctx, 'sessions');
            let snapshot;
            try {
              snapshot = sessions?.list?.getSnapshot?.();
            } catch {
              snapshot = undefined;
            }
            const byId = snapshot?.byId;
            if (byId === null || typeof byId !== 'object') return [];
            const rows = [];
            for (const key of Object.keys(byId)) {
              const row = byId[key];
              if (row === null || typeof row !== 'object') continue;
              if (row.origin === 'subagent') continue;
              if (row.blank === true) continue;
              const sessionId = typeof row.sessionId === 'string' ? row.sessionId : key;
              if (typeof sessionId !== 'string' || sessionId.length === 0) continue;
              rows.push({
                sessionId,
                title: typeof row.title === 'string' ? row.title : '',
                updatedAt: typeof row.updatedAt === 'number' ? row.updatedAt : 0,
                running: row.running === true,
              });
            }
            rows.sort((left, right) => right.updatedAt - left.updatedAt);
            return rows;
          }

          /**
           * Subscribe to the Session catalog.
           * @param ctx - client context.
           * @returns newest-first Session rows, refreshed on every catalog change.
           */
          function useSessionRows(ctx) {
            const [rows, setRows] = useState(() => readSessions(ctx));
            useEffect(() => {
              const list = service(ctx, 'sessions')?.list;
              if (typeof list?.subscribe !== 'function') return undefined;
              const refresh = () => setRows(readSessions(ctx));
              refresh();
              return list.subscribe(refresh);
            }, [ctx]);
            return rows;
          }

          const buttonStyle = {
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            height: '22px',
            padding: '0 6px',
            border: '0',
            borderRadius: 'var(--dsw-radius-sm)',
            background: 'transparent',
            color: 'var(--dsw-alias-label-secondary)',
            font: 'inherit',
            fontSize: '12px',
            lineHeight: '18px',
            cursor: 'pointer',
            whiteSpace: 'nowrap',
          };

          const fieldStyle = {
            boxSizing: 'border-box',
            width: '100%',
            border: '0.5px solid var(--dsw-alias-border-l1)',
            borderRadius: 'var(--dsw-radius-sm)',
            background: 'transparent',
            color: 'var(--dsw-alias-label-primary)',
            font: 'inherit',
            fontSize: '12px',
            lineHeight: '18px',
            padding: '4px 6px',
          };

          /**
           * The keyed glyph the Session menu row draws before its label, in the same
           * 16px outline style as the board's and the sidebar's own menu icons.
           * @returns the icon element.
           */
          function AddIcon() {
            return h(
              'svg',
              {
                width: 16,
                height: 16,
                viewBox: '0 0 16 16',
                fill: 'none',
                'aria-hidden': true,
                style: { display: 'block' },
              },
              h('rect', {
                x: 2.4,
                y: 2.9,
                width: 7.2,
                height: 9.2,
                rx: 1.5,
                stroke: 'currentColor',
                strokeWidth: 1.3,
              }),
              h('path', {
                d: 'M9.2 12.3 13.1 8.4',
                stroke: 'currentColor',
                strokeWidth: 1.3,
                strokeLinecap: 'round',
              }),
              h('path', {
                d: 'M10.3 8.1h2.9v2.9',
                stroke: 'currentColor',
                strokeWidth: 1.3,
                strokeLinecap: 'round',
                strokeLinejoin: 'round',
              }),
            );
          }

          /**
           * Put one Session on the board as a new card.
           * @param ctx - client context.
           * @param target - the captured Session row target.
           */
          async function addSessionToBoard(ctx, target) {
            const sessionId = typeof target?.sessionId === 'string' ? target.sessionId : '';
            if (sessionId.length === 0) throw new Error('session-link: the Session row carried no id');
            const rawTitle = typeof target?.displayTitle === 'string' ? target.displayTitle.trim() : '';
            const title = rawTitle.length > 0 ? rawTitle : tr('card.untitled');
            await dispatchAction(ctx, 'create-card', {
              sessionId,
              title,
              description: tr('card.description', { id: sessionId }),
              prompt: tr('card.prompt', { title }),
            });
            // Show the board so the new card is visibly there.
            try {
              service(ctx, 'layout')?.selectPanel?.(BOARD_PANEL);
            } catch {
              // Opening the panel is a convenience; the card already exists.
            }
            try {
              service(ctx, 'contextMenus')?.notify?.(tr('menu.added'), true);
            } catch {
              // Confirmation is optional; the card is already on the board.
            }
          }

          /**
           * Card decoration: a badge that jumps straight to the linked Session.
           * @param props - card decoration owner props.
           * @returns the badge, or null when this card links nothing.
           */
          function CardSessionBadge(props) {
            const ctx = props.ctx;
            const link = linkOf(props.task);
            if (link === null) return null;
            const title = link.title.trim().length > 0 ? link.title : tr('card.untitled');
            return h(
              'button',
              {
                type: 'button',
                'data-dsh-session-link': 'card-badge',
                title: `${tr('badge.title')}: ${title}`,
                onClick: event => {
                  event.preventDefault();
                  event.stopPropagation();
                  openSession(ctx, link.sessionId);
                },
                style: {
                  ...buttonStyle,
                  color: 'var(--dsw-alias-state-business-primary)',
                  background: 'var(--dsw-alias-interactive-bg-hover)',
                  maxWidth: '100%',
                },
              },
              h(
                'svg',
                { width: 12, height: 12, viewBox: '0 0 16 16', 'aria-hidden': true, style: { display: 'block', flex: 'none' } },
                h('path', {
                  d: 'M6.5 9.5 9.5 6.5M7 4.5 8.2 3.3a2.6 2.6 0 0 1 3.7 3.7L10.7 8.2M6.6 8.4 5.4 9.6a2.6 2.6 0 0 0 3.7 3.7l1.2-1.2',
                  fill: 'none',
                  stroke: 'currentColor',
                  strokeWidth: 1.3,
                  strokeLinecap: 'round',
                }),
              ),
              h('span', { style: { overflow: 'hidden', textOverflow: 'ellipsis' } }, title),
            );
          }

          /**
           * Card detail section: show, open, change, or clear the linked Session.
           * @param props - detail section owner props.
           * @returns the section element.
           */
          function DetailSessionSection(props) {
            const ctx = props.ctx;
            const task = props.task;
            const dispatch = props.dispatch;
            const link = linkOf(task);
            const [picker, setPicker] = useState(false);
            const [query, setQuery] = useState('');
            const [failed, setFailed] = useState(false);
            const rows = useSessionRows(ctx);

            const send = useCallback(
              async (action, payload) => {
                setFailed(false);
                try {
                  const accepted = await dispatch({ extensionId: EXTENSION_ID, action, payload });
                  if (accepted === false) throw new Error('the task board refused the action');
                  return true;
                } catch (error) {
                  console.warn('[task-board-session-link] action failed:', error);
                  setFailed(true);
                  return false;
                }
              },
              [dispatch],
            );

            const filtered = useMemo(() => {
              const needle = query.trim().toLowerCase();
              if (needle.length === 0) return rows.slice(0, 8);
              return rows
                .filter(row => row.title.toLowerCase().includes(needle) || row.sessionId.toLowerCase().includes(needle))
                .slice(0, 8);
            }, [rows, query]);

            const header = h(
              'div',
              { style: { display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' } },
              h('span', { style: { fontSize: '12px', fontWeight: 500, color: 'var(--dsw-alias-label-primary)' } }, tr('detail.title')),
            );

            let body;
            if (link === null) {
              body = h(
                'div',
                { style: { display: 'flex', flexDirection: 'column', gap: '6px' } },
                h('span', { style: { fontSize: '12px', color: 'var(--dsw-alias-label-tertiary)' } }, tr('detail.none')),
                h(
                  'button',
                  {
                    type: 'button',
                    'data-dsh-session-link': 'detail-choose',
                    onClick: () => setPicker(value => !value),
                    style: { ...buttonStyle, alignSelf: 'flex-start', color: 'var(--dsw-alias-state-business-primary)' },
                  },
                  picker ? tr('detail.cancel') : tr('detail.choose'),
                ),
              );
            } else {
              const linkedTitle = link.title.trim().length > 0 ? link.title : tr('card.untitled');
              body = h(
                'div',
                { style: { display: 'flex', flexDirection: 'column', gap: '6px' } },
                h(
                  'div',
                  { style: { display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' } },
                  h(
                    'span',
                    {
                      style: {
                        fontSize: '12px',
                        color: 'var(--dsw-alias-label-primary)',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        maxWidth: '100%',
                      },
                      title: link.sessionId,
                    },
                    linkedTitle,
                  ),
                ),
                h(
                  'div',
                  { style: { display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' } },
                  h(
                    'button',
                    {
                      type: 'button',
                      'data-dsh-session-link': 'detail-open',
                      onClick: () => openSession(ctx, link.sessionId),
                      style: { ...buttonStyle, color: 'var(--dsw-alias-state-business-primary)' },
                    },
                    tr('detail.open'),
                  ),
                  h(
                    'button',
                    {
                      type: 'button',
                      'data-dsh-session-link': 'detail-change',
                      onClick: () => setPicker(value => !value),
                      style: buttonStyle,
                    },
                    picker ? tr('detail.cancel') : tr('detail.chooseOther'),
                  ),
                  h(
                    'button',
                    {
                      type: 'button',
                      'data-dsh-session-link': 'detail-unlink',
                      onClick: () => void send('unlink', { taskId: task.id }),
                      style: { ...buttonStyle, color: 'var(--dsw-alias-label-tertiary)' },
                    },
                    tr('detail.unlink'),
                  ),
                ),
              );
            }

            const chooser = picker
              ? h(
                  'div',
                  { style: { marginTop: '8px', display: 'flex', flexDirection: 'column', gap: '4px' } },
                  h('input', {
                    value: query,
                    placeholder: tr('detail.search'),
                    'aria-label': tr('detail.search'),
                    onChange: event => setQuery(event.target.value),
                    style: fieldStyle,
                  }),
                  filtered.length === 0
                    ? h('span', { style: { fontSize: '12px', color: 'var(--dsw-alias-label-tertiary)', padding: '4px 2px' } }, tr('detail.empty'))
                    : h(
                        'div',
                        { style: { display: 'flex', flexDirection: 'column', maxHeight: '200px', overflowY: 'auto' } },
                        ...filtered.map(row =>
                          h(
                            'button',
                            {
                              key: row.sessionId,
                              type: 'button',
                              'data-dsh-session-link': 'detail-row',
                              title: row.sessionId,
                              onClick: () => {
                                void send('link', {
                                  taskId: task.id,
                                  sessionId: row.sessionId,
                                  title: row.title.trim().length > 0 ? row.title : tr('card.untitled'),
                                }).then(ok => {
                                  if (ok) setPicker(false);
                                });
                              },
                              style: {
                                display: 'flex',
                                alignItems: 'center',
                                gap: '6px',
                                width: '100%',
                                padding: '5px 6px',
                                border: '0',
                                borderRadius: 'var(--dsw-radius-sm)',
                                background: 'transparent',
                                color: 'var(--dsw-alias-label-primary)',
                                font: 'inherit',
                                fontSize: '12px',
                                textAlign: 'left',
                                cursor: 'pointer',
                              },
                            },
                            h(
                              'span',
                              { style: { flex: '1 1 auto', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } },
                              row.title.trim().length > 0 ? row.title : tr('card.untitled'),
                            ),
                            row.running
                              ? h('span', { style: { flex: 'none', fontSize: '11px', color: 'var(--dsw-alias-state-success-primary)' } }, tr('detail.running'))
                              : null,
                          ),
                        ),
                      ),
                )
              : null;

            return h(
              'div',
              {
                'data-dsh-session-link': 'detail-section',
                style: {
                  marginTop: '10px',
                  paddingTop: '10px',
                  borderTop: '0.5px solid var(--dsw-alias-border-l2)',
                  display: 'flex',
                  flexDirection: 'column',
                },
              },
              header,
              body,
              failed ? h('span', { role: 'status', style: { marginTop: '4px', fontSize: '11px', color: 'var(--dsw-alias-state-error-primary)' } }, tr('detail.failed')) : null,
              chooser,
              h('span', { style: { marginTop: '6px', fontSize: '11px', color: 'var(--dsw-alias-label-tertiary)' } }, tr('detail.note')),
            );
          }

          return {
            inject: ['slots'],
            apply(ctx) {
              const withContext = Component => props => h(Component, { ...props, ctx });

              // Hover, pressed and keyboard-focus states for this plugin's own
              // controls, written once with the host's theme tokens so they follow
              // the palette and disappear with the plugin.
              ctx.effect(() => {
                if (typeof document === 'undefined') return () => {};
                const selector = '[data-dsh-session-link]';
                const style = document.createElement('style');
                style.dataset.plugin = 'dsh-task-board-session-link';
                style.dataset.pluginCss = 'dsh-task-board-session-link/controls';
                style.textContent = [
                  `button${selector}{transition:background-color .12s ease,box-shadow .12s ease,transform .08s ease}`,
                  `button${selector}:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}`,
                  `button${selector}:active:not(:disabled){transform:scale(.985)}`,
                  `button${selector}:focus-visible{outline:none;box-shadow:inset 0 0 0 2px var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary))}`,
                ].join('\n');
                document.head.appendChild(style);
                return () => style.remove();
              }, 'task-board-session-link: control styles');

              // The menu row's glyph: a keyed slot the context menu resolves from the
              // action's `icon.key`, so the row is drawn by the host like every other
              // entry (icon cell, label, hover and keyboard selection).
              ctx.effect(() =>
                ctx.slots.inject('contextMenu.icon', () =>
                  ctx.slots.register({ name: 'contextMenu.icon', key: 'task-board-session-link.add' }, AddIcon),
                ),
              );

              // The Session row's structured menu contribution. Resolving through the
              // shared menu gives the row the host's own icon, label, hover, focus and
              // failure feedback instead of a hand-drawn button.
              ctx.effect(() =>
                ctx.inject(['contextMenus'], child =>
                  child.effect(() =>
                    child.contextMenus.register({
                      id: 'task-board-session-link',
                      target: 'session',
                      order: 550,
                      // `run` receives no arguments; the captured target comes from
                      // this resolve call.
                      resolve: target => [
                        {
                          id: 'add-to-task-board',
                          label: tr('menu.add'),
                          icon: { key: 'task-board-session-link.add' },
                          failureLabel: tr('menu.failed'),
                          run: () => addSessionToBoard(ctx, target),
                        },
                      ],
                    }),
                  ),
                ),
              );

              ctx.effect(() =>
                ctx.slots.inject('task-board.card.decoration', () =>
                  ctx.slots.register(
                    { name: 'task-board.card.decoration', id: 'task-board-session-link' },
                    withContext(CardSessionBadge),
                  ),
                ),
              );

              ctx.effect(() =>
                ctx.slots.inject('task-board.detail.section', () =>
                  ctx.slots.register(
                    { name: 'task-board.detail.section', id: 'task-board-session-link' },
                    withContext(DetailSessionSection),
                  ),
                ),
              );
            },
          };
        },
      });
    } finally {
      window.__ModuleLoader__ = realLoader
    }

    const faces = captured.map((entry) => {
      try { return entry.factory(require) } catch (error) {
        console.warn('[dsh-workflow-kit] face ' + entry.id + ' failed', error)
        return null
      }
    }).filter(Boolean)

    const inject = Array.from(new Set([].concat(...faces.map((face) => face.inject || []))))

    return {
      inject: inject,
      apply(ctx) {
        const disposers = []
        for (const face of faces) {
          if (!face || typeof face.apply !== 'function') continue
          try {
            const dispose = face.apply(ctx)
            if (typeof dispose === 'function') disposers.push(dispose)
          } catch (error) {
            console.warn('[dsh-workflow-kit] feature failed to mount', error)
          }
        }
        return () => {
          for (const dispose of disposers) {
            try { dispose() } catch { /* ignore */ }
          }
        }
      },
    }
  },
})
