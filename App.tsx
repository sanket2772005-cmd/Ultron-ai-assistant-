import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import {
  Activity, AudioLines, Check, ChevronRight, CircleHelp, Clock3, Command,
  Copy, Cpu, Database, Headphones, KeyRound, LayoutDashboard, Menu, MessageSquare,
  Mic, MicOff, Pencil, Plus, RefreshCw, Search, Send, Settings, ShieldCheck,
  Square, Trash2, Volume2, Wifi, X, Zap
} from 'lucide-react';
import AICore from './components/AICore';
import type { Conversation, CoreState, Message } from './types';
import { getStatus, sendChat, testConnection } from './services/api';
import { loadConversations, saveConversations } from './services/storage';

type Page = 'overview' | 'chat' | 'voice' | 'history' | 'api' | 'settings';
type ServerStatus = { configured: boolean; provider: string; model: string };
const uid = () => crypto.randomUUID?.() ?? Math.random().toString(36).slice(2);
const PREF_KEY = 'ultron.preferences.v1';
const readPrefs = () => { try { return JSON.parse(localStorage.getItem(PREF_KEY) || '{}'); } catch { return {}; } };
const nav: { id: Page; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Command center', icon: LayoutDashboard },
  { id: 'chat', label: 'AI conversation', icon: MessageSquare },
  { id: 'voice', label: 'Voice interface', icon: Headphones },
  { id: 'history', label: 'Memory archive', icon: Clock3 },
  { id: 'api', label: 'API connections', icon: ShieldCheck },
  { id: 'settings', label: 'System settings', icon: Settings },
];

export default function App() {
  const [page, setPage] = useState<Page>('overview');
  const [mobileNav, setMobileNav] = useState(false);
  const [core, setCore] = useState<CoreState>('idle');
  const [clock, setClock] = useState(new Date());
  const [status, setStatus] = useState<ServerStatus>({ configured: false, provider: 'openai', model: 'gpt-4o-mini' });
  const [conversations, setConversations] = useState<Conversation[]>(loadConversations);
  const [activeId, setActiveId] = useState('');
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [provider, setProvider] = useState(() => readPrefs().provider || 'openai');
  const [model, setModel] = useState(() => readPrefs().model || 'gpt-4o-mini');
  const [endpoint, setEndpoint] = useState(() => readPrefs().endpoint || 'https://api.openai.com/v1');
  const [testMessage, setTestMessage] = useState('');
  const [testing, setTesting] = useState(false);
  const [toast, setToast] = useState('');
  const [voiceMessage, setVoiceMessage] = useState('Voice output provider is not configured. Browser speech recognition may be available.');
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(() => !!readPrefs().reducedMotion);
  const [compact, setCompact] = useState(() => !!readPrefs().compact);
  const [assistantName, setAssistantName] = useState(() => readPrefs().assistantName || 'ULTRON');
  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);
  const activeConversation = conversations.find(c => c.id === activeId);
  const messages = activeConversation?.messages ?? [];

  useEffect(() => {
    const timer = window.setInterval(() => setClock(new Date()), 1000);
    getStatus().then(s => { setStatus(s); setProvider(s.provider); setModel(s.model); }).catch(() => undefined);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => { saveConversations(conversations); }, [conversations]);
  useEffect(() => { localStorage.setItem(PREF_KEY, JSON.stringify({ provider, model, endpoint, reducedMotion, compact, assistantName })); }, [provider, model, endpoint, reducedMotion, compact, assistantName]);
  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth' }); }, [messages.length, busy, page, reducedMotion]);
  useEffect(() => { document.body.classList.toggle('reduce-motion', reducedMotion); return () => document.body.classList.remove('reduce-motion'); }, [reducedMotion]);
  useEffect(() => { document.body.classList.toggle('compact-ui', compact); return () => document.body.classList.remove('compact-ui'); }, [compact]);

  const notify = (message: string) => { setToast(message); window.setTimeout(() => setToast(''), 2200); };
  const go = (next: Page) => { setPage(next); setMobileNav(false); };
  const createConversation = () => {
    const item: Conversation = { id: uid(), title: 'New conversation', updatedAt: Date.now(), messages: [] };
    setConversations(prev => [item, ...prev]); setActiveId(item.id); setError(''); go('chat'); return item.id;
  };
  const updateConversation = (id: string, next: Message[], title?: string) => {
    setConversations(prev => prev.map(c => c.id === id ? { ...c, messages: next, updatedAt: Date.now(), title: title ?? c.title } : c));
  };
  const send = async (value = draft, conversationId = activeId, voiceReply = false) => {
    const content = value.trim();
    if (!content || busy) return;
    const targetId = conversationId || createConversation();
    const previous = conversations.find(c => c.id === targetId)?.messages ?? [];
    const userMessage: Message = { id: uid(), role: 'user', content, createdAt: Date.now() };
    const next = [...previous, userMessage];
    updateConversation(targetId, next, previous.length ? undefined : content.slice(0, 42));
    setActiveId(targetId); setDraft(''); setError(''); setBusy(true); setCore('thinking'); go('chat');
    const controller = new AbortController(); abortRef.current = controller;
    try {
      const result = await sendChat(next.map(m => ({ role: m.role, content: m.content })), controller.signal);
      const answer: Message = { id: uid(), role: 'assistant', content: result.content, createdAt: Date.now() };
      updateConversation(targetId, [...next, answer]); setCore('idle');
      if (voiceReply && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel(); const utterance = new SpeechSynthesisUtterance(result.content);
        utterance.onstart = () => { setSpeaking(true); setCore('speaking'); };
        utterance.onend = () => { setSpeaking(false); setCore('idle'); };
        utterance.onerror = () => { setSpeaking(false); setCore('idle'); setVoiceMessage('Browser speech output could not be started.'); };
        window.speechSynthesis.speak(utterance);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') { setCore('idle'); }
      else { setError(err instanceof Error ? err.message : 'An unexpected error occurred.'); setCore('error'); }
    } finally { abortRef.current = null; setBusy(false); }
  };
  const removeConversation = (id: string) => {
    setConversations(prev => prev.filter(c => c.id !== id));
    if (activeId === id) setActiveId('');
  };
  const stopGeneration = () => { abortRef.current?.abort(); setCore('idle'); };
  const regenerate = async () => {
    if (!activeId || busy) return;
    const current = conversations.find(c => c.id === activeId)?.messages ?? [];
    const base = current.at(-1)?.role === 'assistant' ? current.slice(0, -1) : current;
    if (!base.length) return;
    updateConversation(activeId, base); setBusy(true); setCore('thinking'); setError('');
    const controller = new AbortController(); abortRef.current = controller;
    try { const result = await sendChat(base.map(m => ({ role: m.role, content: m.content })), controller.signal);
      updateConversation(activeId, [...base, { id: uid(), role: 'assistant', content: result.content, createdAt: Date.now() }]); setCore('idle');
    } catch (err) { if (err instanceof DOMException && err.name === 'AbortError') setCore('idle'); else { setError(err instanceof Error ? err.message : 'Regeneration failed.'); setCore('error'); } }
    finally { abortRef.current = null; setBusy(false); }
  };
  const renameConversation = (id: string, current: string) => { const name = prompt('Rename conversation', current); if (name?.trim()) setConversations(prev => prev.map(c => c.id === id ? { ...c, title: name.trim().slice(0, 80) } : c)); };
  const testApi = async () => {
    setTesting(true); setTestMessage('Testing connection through the local backend…');
    try { const result = await testConnection(provider, apiKey, model, endpoint); setTestMessage(result.message); }
    catch (err) { setTestMessage(err instanceof Error ? err.message : 'Connection test failed.'); }
    finally { setTesting(false); }
  };
  const startVoice = () => {
    const Speech = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!Speech) { setVoiceMessage('Speech recognition is unavailable in this browser. Try a supported Chromium browser.'); return; }
    try {
      const recognition = new Speech(); recognitionRef.current = recognition; recognition.lang = 'en-US'; recognition.interimResults = false; recognition.continuous = false;
      recognition.onstart = () => { setListening(true); setCore('listening'); setVoiceMessage('Listening. Speak naturally.'); };
      recognition.onerror = (event: any) => { setListening(false); setCore('error'); setVoiceMessage(`Microphone error: ${event.error || 'permission denied'}.`); };
      recognition.onend = () => { setListening(false); setCore('idle'); };
      recognition.onresult = (event: any) => { const spoken = event.results?.[0]?.[0]?.transcript; if (spoken) { setVoiceMessage(`Recognized: “${spoken}”`); void send(spoken, activeId, true); } };
      recognition.start();
    } catch { setVoiceMessage('Could not start the microphone. Check browser permissions and try again.'); }
  };
  const stopVoice = () => { recognitionRef.current?.stop?.(); recognitionRef.current = null; setListening(false); setCore('idle'); };
  const speak = (text: string) => {
    if (!('speechSynthesis' in window)) { setVoiceMessage('Text-to-speech is not supported by this browser.'); return; }
    window.speechSynthesis.cancel(); const utterance = new SpeechSynthesisUtterance(text);
    utterance.onstart = () => { setSpeaking(true); setCore('speaking'); };
    utterance.onend = () => { setSpeaking(false); setCore('idle'); };
    utterance.onerror = () => { setSpeaking(false); setCore('idle'); setVoiceMessage('Browser speech output could not be started.'); };
    window.speechSynthesis.speak(utterance);
  };
  const stopSpeaking = () => { window.speechSynthesis?.cancel(); setSpeaking(false); setCore('idle'); };
  const copy = async (text: string) => { try { await navigator.clipboard.writeText(text); notify('Copied to clipboard'); } catch { notify('Clipboard access unavailable'); } };
  const filtered = useMemo(() => conversations.filter(c => c.title.toLowerCase().includes(query.toLowerCase()) || c.messages.some(m => m.content.toLowerCase().includes(query.toLowerCase()))), [conversations, query]);
  const dateLabel = clock.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  const timeLabel = clock.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  const pageTitle = nav.find(n => n.id === page)?.label ?? 'Command center';

  return <div className="app-shell">
    <div className={`sidebar-backdrop ${mobileNav ? 'show' : ''}`} onClick={() => setMobileNav(false)} />
    <aside className={`sidebar ${mobileNav ? 'sidebar-open' : ''}`}>
      <div className="brand"><div className="brand-mark"><Command size={20}/></div><div><b>{assistantName}</b><small>PERSONAL AI SYSTEM</small></div><button className="icon-btn mobile-close" onClick={() => setMobileNav(false)} aria-label="Close navigation"><X size={18}/></button></div>
      <div className="nav-label">WORKSPACE</div><nav>{nav.map(item => { const Icon = item.icon; return <button key={item.id} className={`nav-item ${page === item.id ? 'active' : ''}`} onClick={() => go(item.id)}><Icon size={18}/><span>{item.label}</span>{item.id === 'chat' && <span className="nav-dot"/>}</button>; })}</nav>
      <div className="sidebar-bottom"><div className="system-mini"><div className="mini-icon"><Cpu size={17}/></div><div><b>Core systems</b><small><i/> Interface operational</small></div></div><div className="sidebar-foot"><span>ULTRON OS</span><span>v1.0.0</span></div></div>
    </aside>
    <main className="main-area">
      <header className="topbar"><button className="icon-btn mobile-menu" onClick={() => setMobileNav(true)} aria-label="Open navigation"><Menu size={19}/></button><div className="crumb"><span>ULTRON</span><b>/</b>{pageTitle}</div><div className="top-right"><div className="online-pill"><i/> SYSTEM ONLINE</div><span className="top-time">{timeLabel}</span><button className="avatar" onClick={() => go('settings')} aria-label="Open settings">U</button></div></header>

      {page === 'overview' && <section className="page dashboard">
        <div className="hero-grid"><div className="hero-copy"><div className="eyebrow"><span/> PERSONAL INTELLIGENCE SYSTEM <span className="eyebrow-line"/></div><h1>GOOD EVENING,<br/><em>COMMANDER.</em></h1><p className="hero-sub">ULTRON SYSTEMS ONLINE. Your command center is ready.</p><div className="hero-actions"><button className="primary-btn" onClick={createConversation}><MessageSquare size={17}/> Start conversation <ChevronRight size={16}/></button><button className="secondary-btn" onClick={() => go('voice')}><AudioLines size={17}/> Activate voice</button></div></div>
          <div className="hero-visual"><div className="visual-grid"/><AICore state={core}/><div className="core-caption"><span className="pulse-dot"/> NEURAL CORE <b>{core.toUpperCase()}</b></div><div className="orbit-label label-a">01 / SYNAPSE</div><div className="orbit-label label-b">∞ / READY</div></div></div>
        <div className="status-strip"><div><span className="status-icon"><Activity size={17}/></span><div><small>CORE STATUS</small><b>Operational</b></div><i className="green-dot"/></div><div><span className="status-icon"><Wifi size={17}/></span><div><small>AI CONNECTION</small><b>{status.configured ? 'Connected' : 'Awaiting API key'}</b></div><i className={status.configured ? 'green-dot' : 'amber-dot'}/></div><div><span className="status-icon"><AudioLines size={17}/></span><div><small>VOICE ENGINE</small><b>Browser voice · Provider standby</b></div><i className="amber-dot"/></div><div><span className="status-icon"><Clock3 size={17}/></span><div><small>LOCAL DATE</small><b>{dateLabel}</b></div></div></div>
        <div className="section-heading"><div><div className="eyebrow">COMMAND DECK</div><h2>Quick actions</h2></div><span className="section-note">SELECT A MODULE TO BEGIN</span></div>
        <div className="quick-grid"><Quick icon={<MessageSquare/>} number="01" name="AI Conversation" desc="Engage with your intelligence engine." action={createConversation}/><Quick icon={<AudioLines/>} number="02" name="Voice Assistant" desc="Hands-free input and browser speech." action={() => go('voice')}/><Quick icon={<KeyRound/>} number="03" name="API Connections" desc="Configure your AI provider securely." action={() => go('api')}/><Quick icon={<Database/>} number="04" name="Memory Archive" desc="Revisit your saved conversations." action={() => go('history')}/><Quick icon={<Settings/>} number="05" name="System Settings" desc="Tune your command environment." action={() => go('settings')}/><Quick icon={<Cpu/>} number="06" name="System Information" desc="Review runtime and integration status." action={() => go('api')}/></div>
      </section>}

      {page === 'chat' && <section className="page chat-page"><div className="page-heading"><div><div className="eyebrow">NEURAL INTERFACE / 01</div><h1>Let's think <em>together.</em></h1><p>Ask anything. ULTRON is ready when you are.</p></div><button className="secondary-btn small" onClick={createConversation}><Plus size={16}/> New chat</button></div>
        <div className="chat-layout"><div className="chat-panel"><div className="chat-toolbar"><div className="chat-live"><span className="pulse-dot"/> SECURE SESSION <span className="muted">· {activeConversation?.title || 'New session'}</span></div><button className="icon-btn" title="Delete this conversation" onClick={() => activeId && removeConversation(activeId)}><Trash2 size={16}/></button></div>
          <div className="messages">{messages.length === 0 && <div className="empty-chat"><AICore state="idle" compact/><h3>Systems online.</h3><p>How may I assist you today, Commander?</p><div className="suggestions"><button onClick={() => setDraft('Help me plan my day.')}>Plan my day <ChevronRight size={13}/></button><button onClick={() => setDraft('Explain a complex topic simply.')}>Explain a topic <ChevronRight size={13}/></button><button onClick={() => setDraft('Help me brainstorm a project.')}>Brainstorm <ChevronRight size={13}/></button></div></div>}
            {messages.map((message, index) => <article className={`message ${message.role}`} key={message.id}><div className="message-avatar">{message.role === 'assistant' ? <Command size={16}/> : 'U'}</div><div className="message-body"><div className="message-meta"><b>{message.role === 'assistant' ? assistantName : 'YOU'}</b><span>{new Date(message.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span></div><div className="message-content">{renderMessage(message.content)}</div>{message.role === 'assistant' && <div className="message-actions"><button onClick={() => copy(message.content)}><Copy size={13}/> Copy</button><button onClick={() => speak(message.content)}><Volume2 size={13}/> Read aloud</button>{index === messages.length - 1 && <button onClick={regenerate} disabled={busy}><RefreshCw size={13}/> Regenerate</button>}</div>}</div></article>)}
            {busy && <div className="thinking-row"><div className="message-avatar"><Command size={16}/></div><div><span className="typing-dots"><i/><i/><i/></span><small>ULTRON is processing</small></div></div>}
            {error && <div className="error-banner"><CircleHelp size={16}/><span>{error}</span><button onClick={() => setError('')}><X size={14}/></button></div>}<div ref={bottomRef}/>
          </div>
          <form className="composer" onSubmit={e => { e.preventDefault(); void send(); }}><textarea value={draft} onChange={e => setDraft(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send(); } }} placeholder="Message ULTRON…" rows={2}/><div className="composer-tools"><span>ENTER TO SEND · SHIFT + ENTER FOR NEW LINE</span><div><button type="button" className="icon-btn" onClick={startVoice} title="Voice input"><Mic size={17}/></button>{busy ? <button type="button" className="send-btn stop-btn" onClick={stopGeneration} aria-label="Stop generation"><Square size={15}/></button> : <button className="send-btn" disabled={!draft.trim()} aria-label="Send message"><Send size={17}/></button>}</div></div></form>
        </div><aside className="chat-aside"><div className="aside-card core-aside"><div className="eyebrow">NEURAL CORE</div><AICore state={core} compact/><b>{core.toUpperCase()}</b><small>Application state indicator</small></div><div className="aside-card"><div className="aside-title">SESSION INFO <Zap size={15}/></div><div className="info-line"><span>AI provider</span><b>{status.provider}</b></div><div className="info-line"><span>Model</span><b>{status.model}</b></div><div className="info-line"><span>Connection</span><b className={status.configured ? 'good' : 'warn'}>{status.configured ? 'Connected' : 'Not configured'}</b></div></div><div className="aside-hint"><ShieldCheck size={17}/><p>Your conversations are saved locally in this browser.</p></div></aside></div>
      </section>}

      {page === 'voice' && <section className="page voice-page"><div className="page-heading"><div><div className="eyebrow">AUDIO SUBSYSTEM / 02</div><h1>Speak to <em>{assistantName}.</em></h1><p>Browser speech input and output · External voice provider adapter ready for integration.</p></div></div><div className="voice-stage"><div className="voice-orbit"><AICore state={core}/></div><div className="voice-state">{listening ? 'I AM LISTENING' : speaking ? 'SPEAKING' : core === 'thinking' ? 'PROCESSING YOUR REQUEST' : 'VOICE SYSTEM STANDBY'}</div><p>{voiceMessage}</p><div className="voice-controls"><button className="primary-btn" onClick={listening ? stopVoice : startVoice}>{listening ? <MicOff size={17}/> : <Mic size={17}/>} {listening ? 'Stop listening' : 'Activate microphone'}</button><button className="secondary-btn" onClick={speaking ? stopSpeaking : () => speak('Systems online. How may I assist you?')}>{speaking ? <Square size={16}/> : <Volume2 size={17}/>} {speaking ? 'Stop speaking' : 'Test voice output'}</button></div><div className="voice-warning"><ShieldCheck size={17}/><span>Speech recognition and speech synthesis use browser capabilities. A third-party voice API is not configured; this interface does not claim one is connected.</span></div></div></section>}

      {page === 'api' && <section className="page settings-page"><div className="page-heading"><div><div className="eyebrow">SECURITY & INTEGRATIONS / 03</div><h1>API <em>connections.</em></h1><p>Test provider credentials or configure the server environment for live chat.</p></div></div><div className="settings-grid"><div className="settings-card"><div className="card-heading"><div className="card-icon"><KeyRound size={19}/></div><div><h3>Provider connection test</h3><p>Credentials are used for this test only and are not saved.</p></div></div><label>AI PROVIDER</label><select value={provider} onChange={e => setProvider(e.target.value)}><option value="openai">OpenAI</option><option value="openai-compatible">OpenAI-compatible endpoint</option></select><label>API KEY <span className="optional">· one-time test only</span></label><input type="password" value={apiKey} onChange={e => setApiKey(e.target.value)} placeholder="Paste key for connection test" autoComplete="off"/><label>MODEL</label><input value={model} onChange={e => setModel(e.target.value)} placeholder="e.g. gpt-4o-mini"/><label>API BASE URL</label><input value={endpoint} onChange={e => setEndpoint(e.target.value)} placeholder="https://api.example.com/v1"/><div className="secure-note"><ShieldCheck size={17}/><span>The key is sent to your local backend for the connection test and is not persisted or returned. Actual chat credentials must be set in the server-side .env file.</span></div><div className="form-actions"><button className="primary-btn" onClick={testApi} disabled={!apiKey || testing}>{testing ? 'Testing…' : <><Wifi size={16}/> Test connection</>}</button><button className="secondary-btn" onClick={() => { setApiKey(''); setTestMessage('Temporary key field cleared.'); }}>Clear key</button></div>{testMessage && <div className={`test-result ${testMessage.toLowerCase().includes('verified') ? 'success' : ''}`}>{testMessage}</div>}</div>
        <div className="settings-card side-info"><div className="eyebrow">SERVER STATUS</div><div className="connection-visual"><div className="connection-ring"><ShieldCheck size={27}/></div></div><h3>{status.configured ? 'Provider key detected' : 'Awaiting credentials'}</h3><p>{status.configured ? 'A server-side provider key is configured.' : 'No server-side API key detected. Add one to .env to enable live AI chat.'}</p><div className="info-line"><span>Active provider</span><b>{status.provider}</b></div><div className="info-line"><span>Active model</span><b>{status.model}</b></div><div className="info-line"><span>Secret storage</span><b className="good">Server environment</b></div><button className="text-link" onClick={() => copy('OPENAI_API_KEY=your_key_here')}>Copy env variable template <Copy size={14}/></button></div></div>
        <div className="settings-card instructions"><h3>Secure setup guide</h3><ol><li>Copy <code>.env.example</code> to <code>.env</code> in the project root.</li><li>Add your real key to <code>OPENAI_API_KEY</code>. Never use a <code>VITE_</code> prefix for secrets.</li><li>Set <code>AI_PROVIDER</code>, <code>OPENAI_MODEL</code> and optional <code>OPENAI_BASE_URL</code>.</li><li>Restart ULTRON. The server reads the key; the browser never receives it.</li></ol></div></section>}

      {page === 'history' && <section className="page history-page"><div className="page-heading"><div><div className="eyebrow">LOCAL DATA VAULT / 04</div><h1>Memory <em>archive.</em></h1><p>Your saved conversations, stored in this browser.</p></div><button className="primary-btn" onClick={createConversation}><Plus size={16}/> New conversation</button></div><div className="history-search"><Search size={17}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search conversations…"/></div><div className="history-list">{filtered.map(c => <div className="history-item" key={c.id}><div className="history-icon"><MessageSquare size={18}/></div><div className="history-copy"><b>{c.title}</b><span>{c.messages.length} messages · {new Date(c.updatedAt).toLocaleString()}</span></div><button className="icon-btn" onClick={() => renameConversation(c.id, c.title)} title="Rename conversation"><Pencil size={15}/></button><button className="secondary-btn small" onClick={() => { setActiveId(c.id); go('chat'); }}>Open <ChevronRight size={14}/></button><button className="icon-btn" onClick={() => removeConversation(c.id)} title="Delete conversation"><Trash2 size={16}/></button></div>)}{filtered.length === 0 && <div className="empty-state"><Database size={28}/><h3>No matching conversations</h3><p>Start a conversation and it will appear here.</p></div>}</div><div className="history-footer"><span>{conversations.length} saved conversations</span><button className="text-link danger" onClick={() => { if (confirm('Delete all locally saved conversations?')) { setConversations([]); setActiveId(''); } }}>Clear all history <Trash2 size={14}/></button></div></section>}

      {page === 'settings' && <section className="page settings-page"><div className="page-heading"><div><div className="eyebrow">PREFERENCES / 05</div><h1>System <em>settings.</em></h1><p>Personalize your ULTRON command environment.</p></div></div><div className="settings-grid"><div className="settings-card"><div className="card-heading"><div className="card-icon"><Settings size={19}/></div><div><h3>Interface preferences</h3><p>Display and interaction settings.</p></div></div><div className="setting-row"><div><b>Reduced motion</b><small>Minimize interface animations.</small></div><input type="checkbox" checked={reducedMotion} onChange={e => setReducedMotion(e.target.checked)}/></div><div className="setting-row"><div><b>Compact interface</b><small>Use a tighter dashboard layout.</small></div><input type="checkbox" checked={compact} onChange={e => setCompact(e.target.checked)}/></div><div className="setting-row"><div><b>Assistant name</b><small>Displayed across the interface.</small></div><input className="inline-setting" value={assistantName} onChange={e => setAssistantName(e.target.value.slice(0, 24) || 'ULTRON')}/></div></div><div className="settings-card"><div className="card-heading"><div className="card-icon"><AudioLines size={19}/></div><div><h3>Voice preferences</h3><p>Browser voice capability status.</p></div></div><div className="setting-row"><div><b>Speech recognition</b><small>Browser support and microphone permission.</small></div><span className="setting-value">Browser native</span></div><div className="setting-row"><div><b>Speech output</b><small>Browser text-to-speech.</small></div><span className="setting-value">Available if supported</span></div><button className="text-link" onClick={() => go('voice')}>Open voice interface <ChevronRight size={14}/></button></div></div><div className="settings-card instructions"><h3>Data management</h3><p>Conversation history is saved in localStorage on this device. No cloud memory service is enabled. Clearing browser site data may remove these conversations.</p><button className="secondary-btn small danger-btn" onClick={() => { if (confirm('Permanently clear all ULTRON conversations from this browser?')) { setConversations([]); setActiveId(''); } }}><Trash2 size={15}/> Delete all conversation data</button></div></section>}
      <footer className="app-footer"><span>© 2026 ULTRON SYSTEMS</span><span><i/> LOCAL INTERFACE OPERATIONAL</span><span>BUILT FOR THE FUTURE</span></footer>
    </main>
    {toast && <div className="toast"><Check size={15}/>{toast}</div>}
  </div>;
}

function Quick({ icon, number, name, desc, action }: { icon: ReactNode; number: string; name: string; desc: string; action: () => void }) {
  return <button className="quick-card" onClick={action}><div className="quick-top"><span className="quick-icon">{icon}</span><span>{number}</span></div><h3>{name}</h3><p>{desc}</p><div className="quick-arrow"><ChevronRight size={17}/></div></button>;
}
function renderMessage(content: string) {
  // Small, safe Markdown subset: escape HTML before applying formatting.
  const escaped = content.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const blocks = escaped.split(/```([\w-]*)\n([\s\S]*?)```/g);
  const html = blocks.map((part, index) => {
    if (index % 3 === 2) return `<pre><code>${part}</code></pre>`;
    if (index % 3 === 1) return '';
    return part.split('\n').map(line => line
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*]+)\*/g, '<em>$1</em>')
    ).join('<br/>');
  }).join('');
  return <div dangerouslySetInnerHTML={{ __html: html }} />;
}
