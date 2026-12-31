import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, ChevronLeft, ChevronRight, Gift, Heart, Home, Maximize2, Music2, Pause, Play, RotateCcw, Settings, Sparkles, Volume2, VolumeX, X } from 'lucide-react';

function getInitials(firstName, secondName) {
  const first = String(firstName || '').trim().charAt(0).toUpperCase();
  const second = String(secondName || '').trim().charAt(0).toUpperCase();
  return `${first}${second}` || 'VS';
}

function CoupleLogo({ config, compact = false }) {
  const initials = config.creatorInitial && config.recipientInitial
    ? `${config.creatorInitial}${config.recipientInitial}`.toUpperCase()
    : getInitials(config.creatorName, config.recipientName);
  return <div className={`couple-logo ${compact ? 'couple-logo-compact' : ''}`} aria-label="Couple logo">
    {config.logoUrl ? <img src={config.logoUrl} alt="Couple logo" /> : <><span>{initials}</span><i /></>}
  </div>;
}

const API_BASE = '/api';

const photos = [
  'https://images.unsplash.com/photo-1516589178581-6cd7833ae3b2?auto=format&fit=crop&w=900&q=85',
  'https://images.unsplash.com/photo-1522673607200-164d1b6ce486?auto=format&fit=crop&w=900&q=85',
  'https://images.unsplash.com/photo-1494774157365-9e04c6720e47?auto=format&fit=crop&w=900&q=85',
  'https://images.unsplash.com/photo-1529636798458-92182e662b40?auto=format&fit=crop&w=900&q=85'
];

const defaultRooms = [
  { id: 1, year: '2019', title: 'The Beginning', subtitle: 'The first hello', text: 'That ordinary moment became the beginning of every extraordinary thing that followed.', effect: 'butterflies', color: '#e8a2af', accent: '#fff0f3' },
  { id: 2, year: '2020', title: 'Growing Together', subtitle: 'Finding our rhythm', text: 'Somewhere between late talks and everyday laughter, we learned how to feel like home.', effect: 'stars', color: '#7f719d', accent: '#e9e2ff' },
  { id: 3, year: '2021', title: 'Beautiful Memories', subtitle: 'Miles & moments', text: 'Every road looked brighter with you beside me, turning small adventures into stories.', effect: 'moonlight', color: '#6d91a8', accent: '#dceef5' },
  { id: 4, year: '2022', title: 'Laughter & Happiness', subtitle: 'Our favorite language', text: 'You made the hardest days lighter and the happiest days impossible to forget.', effect: 'confetti', color: '#c99263', accent: '#ffe9c7' },
  { id: 5, year: '2023', title: 'Through Everything', subtitle: 'Side by side', text: 'We held on, grew softer, and became stronger in the places that truly mattered.', effect: 'candlelight', color: '#a56862', accent: '#f7ddd1' },
  { id: 6, year: '2025', title: 'My Favorite Person', subtitle: 'The one who stays', text: 'In every version of a life I imagine, I find my happiest moments beside you.', effect: 'hearts', color: '#a84d68', accent: '#ffdfe7' },
  { id: 7, year: '2027', title: 'Our Forever', subtitle: 'A promise for tomorrow', text: 'Here is to every chapter still unwritten, and to choosing each other again.', effect: 'fireworks', color: '#a78b55', accent: '#fff1bd' }
];

function readLocalJson(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || 'null');
    return value ?? fallback;
  } catch {
    return fallback;
  }
}

function getPhotoUrl(photo) {
  return typeof photo === 'string' ? photo : photo?.url || '';
}

function getPhotoCaption(photo, fallback) {
  return typeof photo === 'string' ? fallback : photo?.caption || fallback;
}

function getValidPhotos(photos) {
  return Array.isArray(photos) ? photos.filter(photo => photo && getPhotoUrl(photo)) : [];
}

function getInitialView() {
  return location.hash.startsWith('#/admin') || location.pathname.startsWith('/admin') ? 'admin' : 'welcome';
}

function ButterflyField() {
  return <div className="butterfly-field" aria-hidden="true">
    {Array.from({ length: 8 }).map((_, index) => <span key={index} className={`glide-butterfly ${index % 2 === 0 ? 'fly-right' : 'fly-left'}`} style={{ '--i': index, '--top': `${10 + ((index * 19) % 72)}%`, '--delay': `${(index % 4) * 2.4}s`, '--duration': `${10 + (index % 4) * 2}s`, '--lift': `${-90 + ((index * 37) % 180)}px` }}><i /><b /></span>)}
  </div>;
}

function ParticleField({ type }) {
  const count = type === 'stars' ? 24 : 16;
  return <div className={`particles ${type}`} aria-hidden="true">
    {Array.from({ length: count }).map((_, i) => <i key={i} style={{ '--i': i, '--x': `${(i * 37) % 100}%`, '--d': `${5 + (i % 7)}s`, '--s': `${5 + (i % 4)}px` }} />)}
  </div>;
}

function App() {
  const [config, setConfig] = useState(() => {
    const saved = readLocalJson('chapters-published', null);
    const defaults = { rooms: defaultRooms, welcomeTitle: 'Seven Chapters of Us', welcomeMessage: 'To the one who makes every ordinary day feel worth remembering.', welcomeCta: 'Enter our story', creatorName: 'Vamshi', recipientName: 'Sumathi', logoUrl: '/couple-logo.svg', finaleTitle: 'My favorite chapter is whatever comes next.', finaleMessage: 'With you, every new year feels like another beautiful beginning.', defaultMusicUrl: '', showProgress: true, finaleUnlockRule: 'all' };
    return saved ? { ...defaults, ...saved, rooms: Array.isArray(saved.rooms) && saved.rooms.length ? saved.rooms : defaultRooms } : defaults;
  });
  const [view, setView] = useState(getInitialView);
  const [muted, setMuted] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [volume, setVolume] = useState(0.7);
  const [activeRoom, setActiveRoom] = useState(null);
  const [giftOpen, setGiftOpen] = useState(false);
  const [lightbox, setLightbox] = useState(null);
  const [lightboxPhotos, setLightboxPhotos] = useState(photos);
  const [publicNotice, setPublicNotice] = useState('');
  const [completed, setCompleted] = useState(() => {
    const saved = readLocalJson('chapters-progress', []);
    return Array.isArray(saved) ? saved : [];
  });
  const audioRef = useRef(null);

  useEffect(() => localStorage.setItem('chapters-progress', JSON.stringify(completed)), [completed]);
  useEffect(() => {
    const loadPublishedConfig = () => fetch(`${API_BASE}/configuration`)
      .then(async response => {
        if (!response.ok) throw new Error(`Configuration request failed with status ${response.status}`);
        return response.json();
      })
      .then(data => {
        if (data?.published && Array.isArray(data.published.rooms)) {
          setConfig(previous => ({ ...previous, ...data.published }));
        }
        setPublicNotice('');
      })
      .catch(() => setPublicNotice('The published story could not load. Showing saved or sample content.'));
    loadPublishedConfig();

    const syncPublishedConfig = event => {
      if (event?.type !== 'focus' && event?.key !== 'chapters-published') return;
      loadPublishedConfig();
    };
    window.addEventListener('storage', syncPublishedConfig);
    window.addEventListener('focus', syncPublishedConfig);
    return () => {
      window.removeEventListener('storage', syncPublishedConfig);
      window.removeEventListener('focus', syncPublishedConfig);
    };
  }, []);
  useEffect(() => {
    const onHash = () => {
      const adminRoute = location.hash.startsWith('#/admin') || location.pathname.startsWith('/admin');
      setView(adminRoute ? 'admin' : 'welcome');
      if (adminRoute) setGiftOpen(false);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const playTrack = (trackUrl) => {
    if (!trackUrl || !audioRef.current || muted) return;
    if (audioRef.current.src !== trackUrl) audioRef.current.src = trackUrl;
    audioRef.current.loop = true;
    audioRef.current.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
  };
  const enter = () => { playTrack(config.defaultMusicUrl); setView('door'); };
  const openRoom = (room) => {
    setActiveRoom(room);
    setView('room');
    playTrack(room.musicUrl || config.defaultMusicUrl);
  };
  const completeRoom = () => {
    setCompleted(prev => prev.includes(activeRoom.id) ? prev : [...prev, activeRoom.id]);
  };
  const enabledRooms = config.rooms.filter(room => room.enabled !== false);
  const completedEnabled = completed.filter(id => enabledRooms.some(room => room.id === id)).length;
  const progress = enabledRooms.length ? (completedEnabled / enabledRooms.length) * 100 : 0;
  const finaleUnlocked = config.finaleUnlockRule === 'one'
    ? completedEnabled > 0
    : enabledRooms.length > 0 && completedEnabled === enabledRooms.length;

  useEffect(() => {
    if (!audioRef.current) return;
    audioRef.current.muted = muted;
    if (muted) audioRef.current.pause();
  }, [muted]);

  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = volume;
  }, [volume]);

  useEffect(() => {
    if (!activeRoom) return;
    const updatedRoom = config.rooms.find(room => room.id === activeRoom.id);
    if (!updatedRoom) {
      setActiveRoom(null);
      setGiftOpen(false);
      if (view === 'room') setView('hallway');
      return;
    }
    if (updatedRoom !== activeRoom) setActiveRoom(updatedRoom);
  }, [config.rooms, activeRoom, view]);

  useEffect(() => {
    if (view !== 'room' || !activeRoom?.musicUrl || !audioRef.current) return;
    if (audioRef.current.src !== activeRoom.musicUrl) {
      audioRef.current.src = activeRoom.musicUrl;
    }
  }, [view, activeRoom]);

  useEffect(() => {
    if (!playing) return;
    const track = view === 'room' && activeRoom ? (activeRoom.musicUrl || config.defaultMusicUrl) : config.defaultMusicUrl;
    playTrack(track);
  }, [view, activeRoom]);

  return <main>
    <audio
      ref={audioRef}
      preload="metadata"
      controls={view === 'room' && Boolean(activeRoom?.musicUrl)}
      className={view === 'room' && activeRoom?.musicUrl ? 'chapter-audio-player' : 'sr-only'}
      aria-label="Chapter song"
    />
    <div className="grain" />
    {publicNotice && view !== 'admin' && <p className="visitor-notice" role="status">{publicNotice}</p>}
    {view !== 'admin' && <><div className="magical-shine" /><ButterflyField /><CoupleLogo config={config} /></>}  
    <>
      {view === 'welcome' && <Welcome key="welcome" enter={enter} config={config} />}
      {view === 'door' && <Door key="door" onOpen={() => setView('hallway')} />}
      {view === 'hallway' && <Hallway key="hallway" rooms={config.rooms} completed={completed} progress={progress} showProgress={config.showProgress !== false} openRoom={openRoom} playRoomMusic={room => playTrack(room.musicUrl || config.defaultMusicUrl)} openFinal={() => setView('finale')} finaleUnlocked={finaleUnlocked} />}
      {view === 'room' && activeRoom && <Room key={`room-${activeRoom.id}`} room={activeRoom} roomNumber={enabledRooms.findIndex(room => room.id === activeRoom.id) + 1} roomCount={enabledRooms.length} openGift={() => setGiftOpen(true)} back={() => setView('hallway')} next={() => { completeRoom(); const index = enabledRooms.findIndex(room => room.id === activeRoom.id); index < enabledRooms.length - 1 ? openRoom(enabledRooms[index + 1]) : setView('hallway'); }} lightbox={(index) => { setLightboxPhotos(activeRoom.photos?.length ? activeRoom.photos : photos); setLightbox(index); }} />}
      {view === 'finale' && <Finale key="finale" replay={() => { setCompleted([]); setView('hallway'); }} config={config} />}
      {view === 'admin' && <Admin key="admin" config={config} setConfig={setConfig} onPreview={() => { history.replaceState(null, '', '/'); setView('welcome'); }} />}
    </>

    {view !== 'welcome' && view !== 'admin' && <div className="floating-controls">
      <button aria-label={muted ? 'Unmute' : 'Mute'} onClick={() => { setMuted(!muted); if (muted && audioRef.current?.src) audioRef.current.play().catch(() => {}); }}>{muted ? <VolumeX /> : <Volume2 />}</button>
      <button aria-label={playing ? 'Pause music' : 'Play music'} onClick={() => { if (playing) { audioRef.current?.pause(); setPlaying(false); } else { const track = view === 'room' && activeRoom ? (activeRoom.musicUrl || config.defaultMusicUrl) : config.defaultMusicUrl; playTrack(track); } }}>{playing ? <Pause /> : <Play />}</button>
      <label className="volume-control"><span className="sr-only">Music volume</span><input aria-label="Music volume" type="range" min="0" max="1" step="0.05" value={volume} onChange={event => setVolume(Number(event.target.value))} /></label>
    </div>}

    <AnimatePresence>{giftOpen && activeRoom && <GiftModal room={activeRoom} close={() => setGiftOpen(false)} />}</AnimatePresence>
    <AnimatePresence>{lightbox !== null && <Lightbox photos={lightboxPhotos} index={lightbox} setIndex={setLightbox} close={() => setLightbox(null)} />}</AnimatePresence>
  </main>;
}

function Welcome({ enter, config }) {
  const title = (config.welcomeTitle || 'Seven Chapters').replace(/ of Us$/i, '').trim();
  return <motion.section className="welcome screen" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
    <div className="welcome-glow" />
    <motion.div className="welcome-copy" initial={{ y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 1, delay: .25 }}>
      <p className="eyebrow">{config.creatorName || 'Vamshi'} &amp; {config.recipientName || 'Sumathi'}</p>
      <h1>{title}<br /><em>{config.recipientName ? `for ${config.recipientName}` : 'of Us'}</em></h1>
      <p className="welcome-message">{config.welcomeMessage}</p>
      <button className="primary-button" onClick={enter}>{config.welcomeCta || 'Enter our story'} <Heart size={17} fill="currentColor" /></button>
    </motion.div>
  </motion.section>;
}

function Door({ onOpen }) {
  const [opening, setOpening] = useState(false);
  const open = () => { setOpening(true); setTimeout(onOpen, window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1700); };
  return <motion.section className={`door-screen screen ${opening ? 'door-is-opening' : ''}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
    <ParticleField type="hearts" />
    {opening && <div className="opening-heart-field" aria-hidden="true">{Array.from({ length: 28 }).map((_, index) => <i key={index} style={{ '--i': index, '--x': `${8 + ((index * 31) % 84)}%`, '--drift': `${((index * 29) % 140) - 70}px`, '--delay': `${(index % 8) * .07}s` }} />)}</div>}
    <div className="door-instruction"><Sparkles size={16} /> Before the next chapter</div>
    <button className={`grand-door ${opening ? 'opening' : ''}`} onClick={open} aria-label="Open entrance door">
      <span className="door-half door-left"><b>7</b></span>
      <span className="door-half door-right"><b>CHAPTERS</b></span>
      <span className="door-light" />
    </button>
  </motion.section>;
}

function Hallway({ rooms, completed, progress, showProgress, openRoom, playRoomMusic, openFinal, finaleUnlocked }) {
  const [openingRoom, setOpeningRoom] = useState(null);
  const enabledRooms = rooms.filter(room => room.enabled !== false);
  const enterRoom = (room) => {
    setOpeningRoom(room.id);
    playRoomMusic(room);
    window.setTimeout(() => openRoom(room), window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 920);
  };
  return <motion.section className="hallway screen" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
    <header className="topbar">
      <div><p className="eyebrow">Our story</p><h2>The Hallway</h2></div>
      {showProgress && <div className="progress-wrap"><span>{completed.filter(id => enabledRooms.some(room => room.id === id)).length} of {enabledRooms.length} chapters</span><div className="progress-track"><i style={{ width: `${progress}%` }} /></div></div>}
    </header>
    <div className="room-grid">
      {enabledRooms.map((room, index) => {
        const visited = completed.includes(room.id);
        return <motion.button key={room.id} className={`room-door ${openingRoom === room.id ? 'room-door-opening' : ''}`} style={{ '--room': room.color, '--accent': room.accent }} onClick={() => !openingRoom && enterRoom(room)} initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: .08 * index }}>
          <span className="door-arch">
            <span className="floral-door-left" />
            <span className="floral-door-right" />
            <span className="door-glow" />
            <i />
            <b className="door-center-mark">{visited ? <Heart size={14} fill="currentColor" /> : String(index + 1).padStart(2, '0')}</b>
          </span>
          <span className="room-meta"><b>{room.year}</b><strong>{room.title}</strong><small>{visited ? 'Revisit chapter' : room.subtitle}</small></span>
        </motion.button>;
      })}
    </div>
    {finaleUnlocked && <motion.button className="final-button" onClick={openFinal} initial={{ scale: 0 }} animate={{ scale: 1 }}>Open the final surprise <Sparkles size={17} /></motion.button>}
  </motion.section>;
}

function Room({ room, roomNumber, roomCount, openGift, back, next, lightbox }) {
  const [opening, setOpening] = useState(true);
  useEffect(() => {
    const timer = setTimeout(() => setOpening(false), window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1000);
    return () => clearTimeout(timer);
  }, [room.id]);
  const loveLines = ['LOVE YOU', 'MY FOREVER', 'STAY WITH ME', 'YOU MAKE ME SMILE', 'YOU ARE HOME', 'MY FAVORITE PERSON', 'ONLY YOU'];
  const introLine = loveLines[roomNumber - 1] || 'A NEW CHAPTER';
  const validRoomPhotos = getValidPhotos(room.photos);
  const roomPhotos = validRoomPhotos.length ? validRoomPhotos : photos;
  return <motion.section className="room-screen screen" style={{ '--room': room.color, '--accent': room.accent }} initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }}>
    <AnimatePresence>{opening && <motion.div className="room-love-intro" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: .18 }}>
      <div className="intro-heart-field" aria-hidden="true">{Array.from({ length: 22 }).map((_, index) => <i key={index} style={{ '--i': index, '--x': `${8 + ((index * 41) % 84)}%`, '--drift': `${((index * 31) % 150) - 75}px`, '--delay': `${(index % 7) * .06}s` }} />)}</div>
      <motion.p className={`intro-line intro-line-${Math.min(roomNumber, 7)}`} initial={{ scale: .72, opacity: 0, y: 18, letterSpacing: '8px' }} animate={{ scale: [0.72, 1.08, 1], opacity: [0, 1, 0.82, 1], y: 0, letterSpacing: ['8px', '3px', '2px'] }} exit={{ scale: 1.12, opacity: 0 }} transition={{ duration: .82, times: [0, .38, .68, 1], ease: 'easeOut' }}>{introLine}</motion.p>
    </motion.div>}</AnimatePresence>
    <motion.div className="room-content" animate={{ opacity: opening ? 0 : 1, scale: opening ? 1.025 : 1 }} transition={{ duration: .42, delay: opening ? 0 : .08 }}>
    <ParticleField type={room.effect} />
    <header className="room-nav"><button onClick={back} aria-label="Back to hallway"><ArrowLeft /> <span>Hallway</span></button><b>{String(roomNumber).padStart(2, '0')} / {String(roomCount).padStart(2, '0')}</b></header>
    <div className="room-layout">
      <motion.div className="room-story" initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: .2 }}>
        <p className="eyebrow">Chapter {room.id} · {room.year}</p>
        <h2>{room.title}</h2>
        <h3>{room.subtitle}</h3>
        <p>{room.text}</p>
        <button className="gift-button" onClick={openGift}><Gift /> <span>Open a little gift</span></button>
      </motion.div>
      <div className="polaroids">
        {roomPhotos.slice(0, 3).map((photo, index) => <motion.button key={getPhotoUrl(photo)} className={`polaroid p${index}`} onClick={() => lightbox(index)} initial={{ scale: .8, opacity: 0, rotate: 0 }} animate={{ scale: 1, opacity: 1, rotate: [-4, 3, -2][index] }} transition={{ delay: .3 + index * .12 }}>
            <img src={getPhotoUrl(photo)} onError={e => e.currentTarget.classList.add('image-unavailable')} alt={typeof photo === 'string' ? `Memory from ${room.title}` : photo.altText || `Memory from ${room.title}`} /><span>{getPhotoCaption(photo, ['One of our days', 'Still my favorite', 'Keep this close'][index])}</span><Maximize2 className="expand" />
        </motion.button>)}
      </div>
    </div>
    <div className="room-footer"><button onClick={back}><ChevronLeft /> Previous</button><button className="mark-read" onClick={next}>Continue <ChevronRight /></button></div>
    </motion.div>
  </motion.section>;
}

function GiftModal({ room, close }) {
  const [opened, setOpened] = useState(false);
  const gift = room.gift || {};
  const payloadType = gift.payloadType === 'video' ? 'mixed' : gift.payloadType || 'mixed';
  const showPhotos = ['photo', 'gallery', 'mixed'].includes(payloadType);
  const showAudio = ['audio', 'mixed'].includes(payloadType) && (gift.audioUrl || room.musicUrl);
  const showMessage = ['message', 'letter', 'mixed'].includes(payloadType);
  const validGiftPhotos = getValidPhotos(gift.photos);
  const validRoomPhotos = getValidPhotos(room.photos);
  const giftPhotos = validGiftPhotos.length ? validGiftPhotos : validRoomPhotos.length ? validRoomPhotos : photos;
  return <motion.div className="modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
    <motion.article className={`gift-modal ${opened ? 'gift-opened' : ''}`} initial={{ scale: .85, y: 30 }} animate={{ scale: 1, y: 0 }} exit={{ scale: .9, opacity: 0 }}>
      <button className="modal-close" onClick={close} aria-label="Close"><X /></button>

      {!opened ? <div className="gift-stage closed-stage">
        <p className="eyebrow">{gift.teaser || `A surprise from ${room.year}`}</p>
        <h2>{gift.title || 'A little piece of us'}</h2>
        <button className="gift-box" onClick={() => setOpened(true)} aria-label="Open gift box">
          <span className="gift-lid"><i /><b /></span>
          <span className="gift-body"><i /><b /></span>
          <span className="gift-ribbon-vertical" />
        </button>
        <p className="gift-tap-copy">Tap the box to open <Heart size={15} fill="currentColor" /></p>
      </div> : <div className="gift-stage reveal-stage">
        <div className="rising-gift-lid" aria-hidden="true"><i /><b /></div>
        <div className="gift-burst" aria-hidden="true">
          {Array.from({ length: 18 }).map((_, index) => <i key={index} className={index % 3 === 0 ? 'butterfly-symbol' : index % 3 === 1 ? 'love-symbol' : 'spark-symbol'} style={{ '--i': index, '--tx': `${((index * 41) % 220) - 110}px`, '--delay': `${(index % 6) * .08}s` }} />)}
        </div>
        {showPhotos && <div className="revealed-polaroids">
          {giftPhotos.slice(0, 3).map((photo, index) => {
            const photoUrl = getPhotoUrl(photo);
            const caption = getPhotoCaption(photo, ['The first spark', 'Right here with you', 'For every tomorrow'][index]);
            return <motion.div key={photoUrl} className={`revealed-photo revealed-photo-${index}`} initial={{ y: 120, scale: .25, opacity: 0, rotate: 0 }} animate={{ y: 0, scale: 1, opacity: 1, rotate: [-8, 4, -3][index] }} transition={{ type: 'spring', stiffness: 85, damping: 12, delay: .45 + index * .22 }}>
              <img src={photoUrl} alt={typeof photo === 'string' ? `Memory from ${room.title}` : photo.altText || `Memory from ${room.title}`} />
              <span>{caption || `Memory ${index + 1}`}</span>
            </motion.div>;
          })}
        </div>}
        {showMessage && <motion.div className={`gift-message ${!showPhotos ? 'gift-message-only' : ''}`} initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: showPhotos ? 1.15 : .25 }}>
          <p className="eyebrow">A note for you</p>
          <h2>{gift.title || 'For all the little moments'}</h2>
          <p>{gift.message || 'Thank you for choosing me, for laughing with me, and for making our ordinary moments feel like the most beautiful place I have ever been.'}</p>
          <div className="signature">Always yours <Heart size={15} fill="currentColor" /></div>
        </motion.div>}
        {showAudio && <audio className="gift-audio" controls preload="none" src={gift.audioUrl || room.musicUrl} />}
      </div>}
    </motion.article>
  </motion.div>;
}

function Lightbox({ photos: lightboxPhotos, index, setIndex, close }) {
  const move = (delta) => setIndex((index + delta + lightboxPhotos.length) % lightboxPhotos.length);
  useEffect(() => {
    const onKeyDown = event => {
      if (event.key === 'Escape') close();
      if (event.key === 'ArrowLeft') move(-1);
      if (event.key === 'ArrowRight') move(1);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [index, lightboxPhotos.length]);
  return <motion.div className="lightbox" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
    <button className="modal-close" onClick={close} aria-label="Close"><X /></button>
    <button className="light-arrow left" onClick={() => move(-1)} aria-label="Previous photo"><ChevronLeft /></button>
    <motion.img key={index} src={getPhotoUrl(lightboxPhotos[index])} onError={e => e.currentTarget.classList.add('image-unavailable')} alt={typeof lightboxPhotos[index] === 'string' ? 'Memory detail' : lightboxPhotos[index].altText || 'Memory detail'} initial={{ scale: .92, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} />
    {getPhotoCaption(lightboxPhotos[index], '') && <p className="lightbox-caption">{getPhotoCaption(lightboxPhotos[index], '')}</p>}
    <button className="light-arrow right" onClick={() => move(1)} aria-label="Next photo"><ChevronRight /></button>
  </motion.div>;
}

function Finale({ replay, config }) {
  return <motion.section className="finale screen" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
    <div className="starscape" />
    <motion.div className="final-heart" initial={{ scale: 0, rotate: -20 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', delay: .25 }}><Heart fill="currentColor" /></motion.div>
    <motion.article initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: .7 }}>
      <p className="eyebrow">Welcome to our forever · 2027</p>
      <h2>{config.finaleTitle || 'My favorite chapter is whatever comes next.'}</h2>
      <p>{config.finaleMessage || 'With you, every new year feels like another beautiful beginning.'}</p>
      <div className="final-actions"><button className="primary-button" onClick={replay}><RotateCcw size={16} /> Revisit our story</button></div>
    </motion.article>
  </motion.section>;
}

function Admin({ config, setConfig, onPreview }) {
  const [loggedIn, setLoggedIn] = useState(false);
  const [authChecking, setAuthChecking] = useState(false);
  const [authConfigured, setAuthConfigured] = useState(true);
  const [activeTab, setActiveTab] = useState('Overview');
  const [draft, setDraft] = useState(() => {
    const saved = readLocalJson('chapters-draft', null);
    return saved ? { ...config, ...saved, rooms: Array.isArray(saved.rooms) ? saved.rooms : config.rooms } : JSON.parse(JSON.stringify(config));
  });
  const [saved, setSaved] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');
  const [adminNotice, setAdminNotice] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);
  const saveTimer = useRef(null);

  useEffect(() => {
    if (!loggedIn) return;
    setDraft({
      ...config,
      rooms: Array.isArray(config.rooms) ? JSON.parse(JSON.stringify(config.rooms)) : []
    });
  }, [config, loggedIn]);

  const saveDraft = (next = draft) => {
    let localStorageError = '';
    try {
      localStorage.setItem('chapters-draft', JSON.stringify(next));
    } catch (error) {
      localStorageError = error.message || 'Browser storage is unavailable';
    }
    setSaved(false);
    setSaveMessage(localStorageError ? 'Saving draft to server; local recovery copy unavailable…' : 'Saving draft…');
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(async () => {
      try {
        const response = await fetch(`${API_BASE}/configuration/draft`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(next)
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.detail || result.error || `Server returned ${response.status}`);
        setSaved(true);
        setSaveMessage(localStorageError ? 'Draft saved to server; local recovery copy unavailable' : 'Draft saved to server');
      } catch (error) {
        setSaved(false);
        const localStatus = localStorageError ? `Local recovery copy failed (${localStorageError}); ` : 'Local draft only — ';
        setSaveMessage(`${localStatus}server save failed: ${error.message}`);
      }
    }, 350);
  };
  const publish = async () => {
    window.clearTimeout(saveTimer.current);
    setAdminNotice('Publishing…');
    try {
      const response = await fetch(`${API_BASE}/configuration/publish`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(draft)
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        const details = Array.isArray(result.details) ? `: ${result.details.join('; ')}` : '';
        throw new Error(`${result.error || 'Publish failed'}${details}`);
      }
      setConfig(draft);
      setSaved(true);
      setSaveMessage('Published successfully');
      setAdminNotice('Your published story is live.');
      try {
        localStorage.setItem('chapters-published', JSON.stringify(draft));
      } catch {
        setAdminNotice('Your story is published. Browser storage is full, so its local copy was not updated.');
      }
    } catch (error) {
      setAdminNotice(`Publish failed: ${error.message}`);
    }
  };
  const updateRoom = (id, field, value) => {
    const next = { ...draft, rooms: draft.rooms.map(room => room.id === id ? { ...room, [field]: value } : room) };
    setDraft(next); saveDraft(next);
  };
  const updateSetting = (field, value) => {
    const next = { ...draft, [field]: value };
    setDraft(next); saveDraft(next);
  };
  const updateGift = (room, field, value) => {
    updateRoom(room.id, 'gift', { ...(room.gift || {}), [field]: value });
  };
  const uploadMedia = async (file, expectedType, onReady) => {
    if (!file) return false;
    if (!file.type.startsWith(`${expectedType}/`)) {
      setAdminNotice(`Please select a ${expectedType} file.`);
      return false;
    }
    if (file.size > 25 * 1024 * 1024) {
      setAdminNotice('Please choose a file smaller than 25 MB.');
      return false;
    }

    try {
      const form = new FormData();
      form.append('file', file);
      const response = await fetch(`${API_BASE}/upload`, { method: 'POST', body: form });
      const contentType = response.headers.get('content-type') || '';
      const result = contentType.includes('application/json') ? await response.json() : { error: `Upload server returned ${response.status}` };
      if (!response.ok) throw new Error(result.detail ? `${result.error}: ${result.detail}` : (result.error || 'Upload failed'));
      onReady(result);
      return true;
    } catch (error) {
      setAdminNotice(`Upload failed: ${error.message || 'Unknown upload error'}`);
      return false;
    }
  };

  const uploadChapterPhoto = async (room, slotIndex, file) => {
    if (!file) return;
    await uploadMedia(file, 'image', result => {
      const photos = Array.from({ length: 3 }, (_, index) => room.photos?.[index] || null);
      photos[slotIndex] = {
        url: result.secureUrl,
        publicId: result.publicId,
        resourceType: result.resourceType,
        format: result.format,
        bytes: result.bytes,
        width: result.width,
        height: result.height,
        caption: photos[slotIndex]?.caption || '',
        altText: file.name
      };
      const next = {
        ...draft,
        rooms: draft.rooms.map(item => item.id === room.id ? { ...item, photos } : item)
      };
      setDraft(next);
      saveDraft(next);
    });
  };

  const login = (event) => {
    event.preventDefault();
    setLoggedIn(true);
  };
  const logout = async () => {
    try {
      const response = await fetch(`${API_BASE}/admin/auth/logout`, { method: 'POST' });
      if (!response.ok) throw new Error('Could not end the admin session');
      setLoggedIn(false);
      setSaveMessage('');
    } catch (error) {
      setAdminNotice(`Logout failed: ${error.message}`);
    }
  };
  const normalizeRooms = (rooms) => rooms.map((room, index) => ({ ...room, order: index + 1, enabled: room.enabled !== false }));
  const addRoom = () => {
    if (draft.rooms.length >= 30) {
      setAdminNotice('A story can contain at most 30 chapters.');
      return;
    }
    const nextRoom = {
      id: Math.max(0, ...draft.rooms.map(room => Number(room.id) || 0)) + 1,
      year: String(new Date().getFullYear()),
      title: 'New Chapter',
      subtitle: 'A new memory',
      text: 'Write this chapter’s story.',
      effect: 'hearts',
      color: '#c77f98',
      accent: '#fff0f3',
      enabled: true,
      photos: [],
      musicUrl: ''
    };
    const next = { ...draft, rooms: [...draft.rooms, nextRoom] };
    setDraft(next); saveDraft(next);
  };
  const duplicateRoom = (room) => {
    if (draft.rooms.length >= 30) {
      setAdminNotice('A story can contain at most 30 chapters.');
      return;
    }
    const copy = { ...room, id: Math.max(0, ...draft.rooms.map(item => Number(item.id) || 0)) + 1, title: `${room.title} Copy`, photos: [...(room.photos || [])], gift: room.gift ? { ...room.gift } : undefined };
    const normalized = normalizeRooms([...draft.rooms, copy]);
    const next = { ...draft, rooms: normalized };
    setDraft(next); saveDraft(next);
  };
  const deleteRoom = (room) => {
    if (!window.confirm(`Delete “${room.title}” permanently from this draft?`)) return;
    const nextRooms = draft.rooms.filter(item => item.id !== room.id);
    const next = { ...draft, rooms: normalizeRooms(nextRooms) };
    setDraft(next); saveDraft(next);
  };
  const moveRoom = (roomId, direction) => {
    const index = draft.rooms.findIndex(room => room.id === roomId);
    const target = index + direction;
    if (target < 0 || target >= draft.rooms.length) return;
    const rooms = [...draft.rooms];
    [rooms[index], rooms[target]] = [rooms[target], rooms[index]];
    const next = { ...draft, rooms: normalizeRooms(rooms) };
    setDraft(next); saveDraft(next);
  };
  const exportBackup = () => {
    const backup = { schemaVersion: 1, exportedAt: new Date().toISOString(), configuration: draft };
    const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'seven-chapters-backup.json';
    link.click();
    URL.revokeObjectURL(url);
  };
  const importBackup = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setAdminNotice('Backup files must be smaller than 2 MB.');
      return;
    }
    try {
      const backup = JSON.parse(await file.text());
      if (backup.schemaVersion !== undefined && backup.schemaVersion !== 1) {
        throw new Error('This backup version is not supported.');
      }
      const imported = backup.configuration || backup;
      if (!Array.isArray(imported.rooms) || imported.rooms.length > 30) {
        throw new Error('Backup must contain at most 30 chapters.');
      }
      const ids = imported.rooms.map(room => room.id);
      if (ids.some(id => !Number.isInteger(id) || id < 1) || new Set(ids).size !== ids.length) {
        throw new Error('Every chapter must have a unique positive integer id.');
      }
      if (!window.confirm('Replace the current draft with this backup?')) return;
      const next = { ...config, ...imported };
      setDraft(next);
      saveDraft(next);
      setAdminNotice('Backup imported into the draft. Publish it to make it live.');
    } catch (error) {
      setAdminNotice(`Backup could not be imported: ${error.message}`);
    }
  };
  const photoCount = draft.rooms.reduce((total, room) => total + getValidPhotos(room.photos).length, 0);
  const mediaItems = draft.rooms.flatMap(room => [
    ...(room.photos || []).map((photo, index) => ({ url: getPhotoUrl(photo), title: getPhotoCaption(photo, `${room.title} · Photo ${index + 1}`), type: 'Photo' })),
    ...(room.musicUrl ? [{ url: room.musicUrl, title: `${room.title} · Music`, type: 'Audio' }] : []),
    ...(room.gift?.audioUrl ? [{ url: room.gift.audioUrl, title: `${room.title} · Gift audio`, type: 'Audio' }] : [])
  ]);
  if (authChecking) return <section className="admin-login screen"><p role="status">Checking admin session…</p></section>;
  if (!loggedIn) return <section className="admin-login screen"><motion.form initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} onSubmit={login}>
    <CoupleLogo config={draft} compact />
    <p className="eyebrow">Private editor</p><h2>Welcome back</h2>
    <button className="primary-button" type="submit">Enter dashboard</button>
  </motion.form></section>;

  const tabs = [['Overview', <Home />], ['Rooms & gifts', <Gift />], ['Animation', <Sparkles />], ['Media', <Music2 />], ['Settings', <Settings />]];
  return <section className="admin-screen screen">
    <aside><div className="brand"><CoupleLogo config={draft} compact /><b>Seven Chapters</b></div><nav>{tabs.map(([name, icon]) => <button key={name} className={activeTab === name ? 'active' : ''} onClick={() => setActiveTab(name)}>{icon}<span>{name}</span></button>)}</nav></aside>
    <div className="admin-main">
      <header><div><p className="eyebrow">Dashboard · {saveMessage || (saved ? 'Saved to server' : 'Draft')}</p><h2>{activeTab}</h2></div><div className="admin-actions"><button className="secondary-button" onClick={exportBackup}>Export JSON</button><label className="secondary-button import-backup">Import JSON<input type="file" accept="application/json,.json" onChange={importBackup} /></label><button className="preview-button" onClick={() => { setConfig(draft); onPreview(); }}>Preview</button><button className="publish-button" onClick={publish}>Publish</button><button className="secondary-button logout-button" onClick={logout}>Log out</button></div></header>
      {adminNotice && <p className="admin-notice" role="status">{adminNotice}</p>}

      {activeTab === 'Overview' && <>
        <div className="stat-grid">{[['Rooms', draft.rooms.length, 'configured'],['Photos', photoCount, 'uploaded'],['Gifts', draft.rooms.filter(room => room.gift?.enabled !== false).length, 'available'],['Status', saved ? 'Saved' : 'Draft', 'publication']].map(([a,b,c]) => <article key={a}><span>{a}</span><strong>{b}</strong><small>{c}</small></article>)}</div>
        <div className="admin-panels"><article><div className="panel-head"><h3>Story chapters</h3><button onClick={() => setActiveTab('Rooms & gifts')}>Edit chapters</button></div>{draft.rooms.map((r, index) => <button className="chapter-row chapter-row-button" key={r.id} onClick={() => setActiveTab('Rooms & gifts')}><b>{String(index + 1).padStart(2,'0')}</b><span><strong>{r.title}</strong><small>{r.year}</small></span><i>{r.enabled === false ? 'Disabled' : 'Draft'}</i></button>)}</article><article><div className="panel-head"><h3>Publication</h3><button onClick={publish}>Publish now</button></div><div className="publish-status"><span>{saved ? 'Draft saved' : 'Not published'}</span><strong>{draft.rooms.filter(room => room.enabled !== false).length} enabled chapters</strong><small>{saveMessage || 'Changes remain drafts until published'}</small></div></article></div>
      </>}

      {activeTab === 'Rooms & gifts' && <div className="room-editor-toolbar"><button type="button" onClick={addRoom} disabled={draft.rooms.length >= 30}>+ Add chapter</button><span>{draft.rooms.length} / 30 chapters</span></div>}
      {activeTab === 'Rooms & gifts' && <div className="room-editor">{draft.rooms.map((room, index) => <motion.article key={room.id} initial={{ y: 8, opacity: 0 }} animate={{ y: 0, opacity: 1 }}><div className="room-editor-number"><span>{String(index + 1).padStart(2,'0')}</span><div className="room-card-actions"><button type="button" onClick={() => moveRoom(room.id, -1)} aria-label="Move chapter up">↑</button><button type="button" onClick={() => moveRoom(room.id, 1)} aria-label="Move chapter down">↓</button><button type="button" onClick={() => duplicateRoom(room)}>Duplicate</button><button type="button" className={room.enabled === false ? '' : 'active-enable'} onClick={() => updateRoom(room.id, 'enabled', room.enabled === false)}>{room.enabled === false ? 'Enable' : 'Enabled'}</button><button type="button" className="delete-room-button" onClick={() => deleteRoom(room)}>Delete</button></div></div><div className="room-editor-fields"><label>Year<input value={room.year} onChange={e => updateRoom(room.id, 'year', e.target.value)} /></label><label>Title<input value={room.title} onChange={e => updateRoom(room.id, 'title', e.target.value)} /></label><label>Subtitle<input value={room.subtitle} onChange={e => updateRoom(room.id, 'subtitle', e.target.value)} /></label><label>Room color<input type="color" value={room.color || '#c77f98'} onChange={e => updateRoom(room.id, 'color', e.target.value)} /></label><label>Accent color<input type="color" value={room.accent || '#fff0f3'} onChange={e => updateRoom(room.id, 'accent', e.target.value)} /></label><label className="wide">Story<textarea rows="3" value={room.text} onChange={e => updateRoom(room.id, 'text', e.target.value)} /></label><div className="wide chapter-photo-slots"><strong>Chapter photos — 3 images</strong>{[0, 1, 2].map(slotIndex => {
              const photo = room.photos?.[slotIndex];
              return <label key={slotIndex}>Photo {slotIndex + 1}<input type="file" accept="image/*" aria-label={`Chapter ${index + 1} photo ${slotIndex + 1}`} onChange={e => { uploadChapterPhoto(room, slotIndex, e.target.files[0]); e.target.value = ''; }} />{photo && <img src={getPhotoUrl(photo)} alt={`Chapter ${index + 1} photo ${slotIndex + 1}`} />}</label>;
            })}<small className="upload-ready">Upload one image in each slot, then publish to show all three on this chapter.</small></div>
<label className="wide">Chapter song (optional)<input type="file" accept="audio/*" onChange={e => uploadMedia(e.target.files[0], 'audio', result => updateRoom(room.id, 'musicUrl', result.secureUrl))} />{room.musicUrl && <small className="upload-ready">Audio attached</small>}</label>
              <label>Gift title<input value={room.gift?.title || ''} placeholder="A little piece of us" onChange={e => updateGift(room, 'title', e.target.value)} /></label>
              <label>Gift teaser<input value={room.gift?.teaser || ''} placeholder={`A surprise from ${room.year}`} onChange={e => updateGift(room, 'teaser', e.target.value)} /></label>
              <label>Gift payload<select value={room.gift?.payloadType === 'video' ? 'mixed' : room.gift?.payloadType || 'mixed'} onChange={e => updateGift(room, 'payloadType', e.target.value)}><option value="message">Message</option><option value="photo">Photo</option><option value="gallery">Gallery</option><option value="audio">Audio / song</option><option value="letter">Letter</option><option value="mixed">Mixed reveal</option></select></label>
              <label className="wide">Gift message<textarea rows="3" value={room.gift?.message || ''} placeholder="Write a private note for this chapter." onChange={e => updateGift(room, 'message', e.target.value)} /></label>
              <label>Gift audio<input type="file" accept="audio/*" onChange={e => uploadMedia(e.target.files[0], 'audio', result => updateGift(room, 'audioUrl', result.secureUrl))} />{room.gift?.audioUrl && <small className="upload-ready">Gift audio attached</small>}</label>
              {getValidPhotos(room.photos).length ? <div className="chapter-photo-list">{getValidPhotos(room.photos).map((photo, photoIndex) => <div className="chapter-photo-item" key={`${getPhotoUrl(photo)}-${photoIndex}`}><img src={getPhotoUrl(photo)} alt={`Chapter ${index + 1} photo ${photoIndex + 1}`} /><input aria-label={`Caption for photo ${photoIndex + 1}`} value={getPhotoCaption(photo, '')} placeholder="Photo caption" onChange={e => { const nextPhotos = [...room.photos]; nextPhotos[photoIndex] = { ...(typeof photo === 'string' ? { url: photo } : photo), caption: e.target.value }; updateRoom(room.id, 'photos', nextPhotos); }} /><button type="button" onClick={() => updateRoom(room.id, 'photos', room.photos.filter((_, photoIndexToRemove) => photoIndexToRemove !== photoIndex))} aria-label="Remove photo"><X /></button></div>)}</div> : null}</div></motion.article>)}</div>}

      {activeTab === 'Settings' && <div className="settings-grid">
        <article><h3>Identity</h3>
          <label>Website title<input value={draft.welcomeTitle || ''} onChange={e => updateSetting('welcomeTitle', e.target.value)} /></label>
          <label>Recipient name<input value={draft.recipientName || ''} onChange={e => updateSetting('recipientName', e.target.value)} /></label>
          <label>Creator full name<input value={draft.creatorName || ''} onChange={e => updateSetting('creatorName', e.target.value)} /></label>
          <label>Welcome button label<input value={draft.welcomeCta || ''} onChange={e => updateSetting('welcomeCta', e.target.value)} /></label>
          <label>Couple logo image<input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" onChange={e => uploadMedia(e.target.files[0], 'image', result => updateSetting('logoUrl', result.secureUrl))} />{draft.logoUrl && <><img className="settings-logo-preview" src={draft.logoUrl} alt="Current couple logo" /><small className="upload-ready">Current draft logo. Publish to update the website header.</small></>}</label>
          <label>Welcome message<textarea rows="4" value={draft.welcomeMessage || ''} onChange={e => updateSetting('welcomeMessage', e.target.value)} /></label>
        </article>
        <article><h3>Finale</h3>
          <label>Final love note<textarea rows="5" value={draft.finaleTitle || ''} onChange={e => updateSetting('finaleTitle', e.target.value)} /></label>
          <label>Finale message<textarea rows="4" value={draft.finaleMessage || ''} onChange={e => updateSetting('finaleMessage', e.target.value)} /></label>
          <label>Unlock rule<select value={draft.finaleUnlockRule || 'all'} onChange={e => updateSetting('finaleUnlockRule', e.target.value)}><option value="all">After all enabled chapters</option><option value="one">After any enabled chapter</option></select></label>
        </article>
        <article><h3>Experience</h3>
          <label className="checkbox-setting"><input type="checkbox" checked={draft.showProgress !== false} onChange={e => updateSetting('showProgress', e.target.checked)} /> Show hallway progress</label>
        </article>
        <article><h3>Default music</h3>
          <label>Entrance, hallway & fallback song<input type="file" accept="audio/*" onChange={e => uploadMedia(e.target.files[0], 'audio', result => updateSetting('defaultMusicUrl', result.secureUrl))} />{draft.defaultMusicUrl && <small className="upload-ready">Default song attached · loops continuously</small>}</label>
        </article>
      </div>}

      {activeTab === 'Animation' && <div className="effect-grid">{draft.rooms.map((room, index) => <article key={room.id}><Sparkles /><div><strong>{room.title}</strong><small>Chapter {index + 1} effect</small></div><select aria-label={`Effect for ${room.title}`} value={room.effect || 'hearts'} onChange={e => updateRoom(room.id, 'effect', e.target.value)}><option value="butterflies">Butterflies</option><option value="stars">Stars</option><option value="moonlight">Moonlight</option><option value="confetti">Confetti</option><option value="candlelight">Candlelight</option><option value="hearts">Hearts</option><option value="fireworks">Fireworks</option></select></article>)}</div>}

      {activeTab === 'Media' && (mediaItems.length ? <div className="media-grid">{mediaItems.map((item, index) => <article key={`${item.url}-${index}`}>{item.type === 'Photo' ? <img src={item.url} alt={item.title} loading="lazy" /> : <audio controls preload="none" src={item.url} />}<div><strong>{item.title}</strong><small>{item.type}</small></div></article>)}</div> : <p className="empty-media">No media uploaded yet. Add chapter photos or audio in the editor.</p>)}
    </div>
  </section>;
}

export default App;
