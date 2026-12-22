(function (root) {
  const $ = id => document.getElementById(id);
  const Time = root.GifsLabTime;
  const Bitrate = root.GifsLabBitrate;
  const Engine = root.GifsLabEngine;
  const Editor = root.GifsLabEditorUI;
  const Tools = root.GifsLabEditorToolsUI;
  const TrimTL = root.GifsLabTrimTimeline;

  const Workspace = {
    _inited: false,
    mode: 'video',
    media: null,
    videoEl: null,
    decodedFrames: null,
    currentFrameIndex: 0,
    playing: false,
    canvas: null,
    canvasWrap: null,
    interactiveLayer: null,
    toolPanelEl: null,
    trimTimeline: null,
    trimState: { startSec: 0, endSec: 1, durationSec: 1, frameCount: 24, fps: 24 },
    output: {
      preserveOriginal: true,
      resolutionCap: 0,
      targetSizeMB: 0,
      fps: 0,
      ditherMode: 'anchored_hybrid',
      ditherStrength: 0.85,
      lossy: true,
      loop: 0,
      outputName: ''
    },
    result: null,
    processing: false,
    loadToken: 0,
    activeTab: 'transform',
    els: {},
    _raf: 0,
    _reversePreviewCache: null,
    _scratchSrc: null,

    async init() {
      if (this._inited) return this;
      this._inited = true;
      this.ensureScreen();
      Editor.init(this);
      Tools.init(this);
      this.bindShell();
      return this;
    },

    _buildScreenHTML() {
      return `
        <div class="topbar">
          <button class="back-btn" data-ws-back>← Back</button>
          <div class="topbar-brand">
            <img src="favicon.png" alt="GifsLab" onerror="this.style.display='none';this.nextElementSibling.style.display='inline'">
            <span>GifsLab</span>
          </div>
          <div style="margin-left:auto;display:flex;gap:6px">
            <button class="mini-btn" data-ws-undo disabled>↶</button>
            <button class="mini-btn" data-ws-redo disabled>↷</button>
          </div>
        </div>

        <h2 class="screen-title" data-ws-title>GifsLab Workspace</h2>

        <section class="card ws-preview-card">
          <div class="ws-stage" style="position:relative;background:#0a0f18;border:1px solid #26344e;border-radius:11px;overflow:hidden;display:flex;align-items:center;justify-content:center;min-height:180px">
            <video data-ws-video playsinline muted preload="auto" style="position:absolute;inset:0;width:100%;height:100%;object-fit:contain;opacity:0;pointer-events:none"></video>
            <div data-ws-canvas-wrap style="position:relative;display:inline-block;line-height:0;max-width:100%;z-index:2">
              <canvas data-ws-canvas style="display:block;max-width:100%;max-height:min(340px,34vh);width:auto;height:auto;background:#0a0f18"></canvas>
              <div data-ws-interactive-layer style="position:absolute;inset:0;touch-action:none;overflow:hidden"></div>
            </div>
            <div style="position:absolute;left:8px;top:8px;background:rgba(7,10,16,.72);padding:4px 8px;border-radius:6px;font-size:11px;color:#7dd3fc;z-index:5" data-ws-badge>—</div>
            <button class="mini-btn" data-ws-play-toggle style="position:absolute;right:8px;bottom:8px;background:rgba(7,10,16,.82);z-index:5;width:38px;height:38px;border-radius:10px;font-size:15px">▶</button>
          </div>
          <div style="font-size:11px;color:#8b9bb4;margin-top:6px;text-align:center" data-ws-play-hint>Press ▶ to loop only the selected range, with your edits applied</div>
        </section>

        <section class="card" data-ws-trim-card>
          <div class="card-title"><span class="step-badge">1</span> Timeline & Trim (Full Video · Swipe to Scroll · Frame Accurate)</div>
          <div id="wsTrimTimeline"></div>
        </section>

        <section class="card">
          <div class="card-title"><span class="step-badge">2</span> Live Editing Tools</div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px" data-ws-tabs>
            ${[
              ['transform', 'Crop/Zoom'],
              ['speed', 'Speed'],
              ['color', 'Color'],
              ['frames', 'Frames'],
              ['overlay', 'Text/Sticker'],
              ['redact', 'Redact']
            ].map(([id, label]) => `<button type="button" class="mini-btn" data-ws-tab="${id}" style="padding:7px 10px;border-radius:8px;font-size:11.5px">${label}</button>`).join('')}
          </div>
          <div data-ws-tool-panel></div>
        </section>

        <section class="card">
          <div class="card-title"><span class="step-badge">3</span> GIF Output Settings</div>
          <div class="grid-2">
            <div class="field">
              <label>Resolution Mode</label>
              <select data-ws-res-mode>
                <option value="original">Original Resolution (Default)</option>
                <option value="cap1080">Cap 1080p</option>
                <option value="cap720">Cap 720p</option>
                <option value="cap480">Cap 480p</option>
                <option value="custom">Custom Max Side</option>
              </select>
            </div>
            <div class="field">
              <label>Target Size (MB, optional)</label>
              <input type="number" data-ws-target-mb min="0" step="0.1" placeholder="Auto / Original">
            </div>
          </div>
          <div class="grid-2" style="margin-top:8px">
            <div class="field">
              <label>Color Smoothing</label>
              <select data-ws-dither>
                <option value="anchored_hybrid">Balanced (Recommended)</option>
                <option value="sierra_lite">High Quality</option>
                <option value="blue_noise">Stable Pattern</option>
                <option value="none">None (Smallest)</option>
              </select>
            </div>
            <div class="field">
              <label>Output Filename</label>
              <input type="text" data-ws-filename placeholder="auto_gifslab.gif">
            </div>
          </div>
          <div class="grid-2" style="margin-top:8px">
            <div class="field">
              <label>Frame Rate (FPS)</label>
              <select data-ws-fps-mode>
                <option value="original">Original</option>
                <option value="24">24 fps</option>
                <option value="20">20 fps</option>
                <option value="15">15 fps</option>
                <option value="12">12 fps</option>
                <option value="10">10 fps</option>
                <option value="8">8 fps</option>
                <option value="custom">Custom</option>
              </select>
            </div>
            <div class="field" data-ws-fps-custom-field style="display:none">
              <label>Custom FPS (1–50)</label>
              <input type="number" data-ws-fps-custom min="1" max="50" step="1" inputmode="numeric" placeholder="e.g. 18">
            </div>
          </div>
          <div class="summary-box" data-ws-estimate style="margin-top:10px">Loading...</div>
          <button class="btn btn-primary" data-ws-generate disabled>⚡ Generate Loop GIF</button>
          <div class="progress-wrap" data-ws-progress style="display:none">
            <div class="progress-bar-bg"><div class="progress-fill" data-ws-progress-fill></div></div>
            <div class="status-text" data-ws-status>Ready</div>
            <button type="button" class="btn btn-secondary" data-ws-cancel style="margin-top:6px">✕ Cancel</button>
          </div>
        </section>

        <section class="card" data-ws-output-card style="display:none">
          <div class="card-title"><span class="step-badge">4</span> Generated GIF (Looping)</div>
          <div style="background:#0a0f18;border:1px solid #26344e;border-radius:11px;padding:8px;text-align:center">
            <img data-ws-result-img alt="GIF preview" style="max-width:100%;max-height:300px;border-radius:8px;display:inline-block">
          </div>
          <div class="stats-grid" style="margin-top:8px">
            <div class="stat-box"><div class="val" data-ws-out-size>—</div><div class="lbl">File Size</div></div>
            <div class="stat-box"><div class="val" data-ws-out-res>—</div><div class="lbl">Resolution</div></div>
            <div class="stat-box"><div class="val" data-ws-out-dur>—</div><div class="lbl">Duration</div></div>
          </div>
          <div class="stats-grid" style="margin-top:6px">
            <div class="stat-box"><div class="val" data-ws-out-fps>—</div><div class="lbl">FPS</div></div>
            <div class="stat-box"><div class="val" data-ws-out-frames>—</div><div class="lbl">Frames</div></div>
            <div class="stat-box"><div class="val" data-ws-out-loop>∞</div><div class="lbl">Loop</div></div>
          </div>
          <button class="btn btn-primary" data-ws-save-lib style="margin-top:10px">💾 Save to Library (Custom Folder)</button>
          <div class="btn-row" style="margin-top:8px">
            <button class="btn btn-secondary" data-ws-save-gallery>📱 Save to Gallery</button>
            <button class="btn btn-secondary" data-ws-download>⬇ Download</button>
            <button class="btn btn-secondary" data-ws-share>📤 Share</button>
          </div>
        </section>
      `;
    },

    ensureScreen() {
      let screen = $('screen-workspace');
      if (!screen) {
        screen = document.createElement('div');
        screen.id = 'screen-workspace';
        screen.className = 'screen';
        document.body.appendChild(screen);
      }
      if (!screen.dataset.ready) {
        screen.innerHTML = this._buildScreenHTML();
        screen.dataset.ready = '1';
      }
      this._cacheEls(screen);
      return screen;
    },

    _cacheEls(screen) {
      this.els = {
        screen,
        video: screen.querySelector('[data-ws-video]'),
        canvas: screen.querySelector('[data-ws-canvas]'),
        canvasWrap: screen.querySelector('[data-ws-canvas-wrap]'),
        interactiveLayer: screen.querySelector('[data-ws-interactive-layer]'),
        badge: screen.querySelector('[data-ws-badge]'),
        playToggle: screen.querySelector('[data-ws-play-toggle]'),
        trimCard: screen.querySelector('[data-ws-trim-card]'),
        trimHost: screen.querySelector('#wsTrimTimeline'),
        tabs: screen.querySelector('[data-ws-tabs]'),
        toolPanel: screen.querySelector('[data-ws-tool-panel]'),
        resMode: screen.querySelector('[data-ws-res-mode]'),
        targetMb: screen.querySelector('[data-ws-target-mb]'),
        dither: screen.querySelector('[data-ws-dither]'),
        fpsMode: screen.querySelector('[data-ws-fps-mode]'),
        fpsCustom: screen.querySelector('[data-ws-fps-custom]'),
        fpsCustomField: screen.querySelector('[data-ws-fps-custom-field]'),
        filename: screen.querySelector('[data-ws-filename]'),
        estimate: screen.querySelector('[data-ws-estimate]'),
        generateBtn: screen.querySelector('[data-ws-generate]'),
        progressWrap: screen.querySelector('[data-ws-progress]'),
        progressFill: screen.querySelector('[data-ws-progress-fill]'),
        status: screen.querySelector('[data-ws-status]'),
        cancelBtn: screen.querySelector('[data-ws-cancel]'),
        outputCard: screen.querySelector('[data-ws-output-card]'),
        resultImg: screen.querySelector('[data-ws-result-img]'),
        outSize: screen.querySelector('[data-ws-out-size]'),
        outRes: screen.querySelector('[data-ws-out-res]'),
        outDur: screen.querySelector('[data-ws-out-dur]'),
        outFps: screen.querySelector('[data-ws-out-fps]'),
        outFrames: screen.querySelector('[data-ws-out-frames]'),
        outLoop: screen.querySelector('[data-ws-out-loop]'),
        saveLibBtn: screen.querySelector('[data-ws-save-lib]'),
        saveGalleryBtn: screen.querySelector('[data-ws-save-gallery]'),
        downloadBtn: screen.querySelector('[data-ws-download]'),
        shareBtn: screen.querySelector('[data-ws-share]'),
        undoBtn: screen.querySelector('[data-ws-undo]'),
        redoBtn: screen.querySelector('[data-ws-redo]')
      };
      this.canvas = this.els.canvas;
      this.canvasWrap = this.els.canvasWrap;
      this.interactiveLayer = this.els.interactiveLayer;
      this.toolPanelEl = this.els.toolPanel;
      this.videoEl = this.els.video;
    },

    bindShell() {
      const s = this.els.screen;
      if (s._wsBound) return;
      s._wsBound = true;

      s.querySelector('[data-ws-back]')?.addEventListener('click', () => {
        this.stopPlayback();
        this.cancelProcessing();
        this.cleanupMedia();
        if (window.App?.internalBack) window.App.internalBack();
        else if (window.App?.navigateTo) window.App.navigateTo('home');
      });

      this.els.undoBtn?.addEventListener('click', () => Editor.undo());
      this.els.redoBtn?.addEventListener('click', () => Editor.redo());

      this.els.tabs?.querySelectorAll('[data-ws-tab]').forEach(btn => {
        btn.addEventListener('click', () => {
          this.activeTab = btn.dataset.wsTab;
          if (this.activeTab === 'transform') Editor.uiMode = 'crop';
          this.highlightTab();
          Tools.render(this.activeTab);
          Editor.renderPreview();
          this.refreshInteractiveLayer();
        });
      });

      this.els.playToggle?.addEventListener('click', () => this.togglePlay());

      this.els.resMode?.addEventListener('change', () => { this.syncOutputOptions(); this.computeEstimate(); });
      this.els.targetMb?.addEventListener('input', () => { this.syncOutputOptions(); this.computeEstimate(); });
      this.els.dither?.addEventListener('change', () => { this.syncOutputOptions(); this.computeEstimate(); });
      this.els.fpsMode?.addEventListener('change', () => {
        const custom = this.els.fpsMode.value === 'custom';
        this.els.fpsCustomField.style.display = custom ? '' : 'none';
        this.syncOutputOptions();
        this.computeEstimate();
      });
      this.els.fpsCustom?.addEventListener('input', () => { this.syncOutputOptions(); this.computeEstimate(); });
      this.els.filename?.addEventListener('input', () => { this.output.outputName = this.els.filename.value.trim(); });

      this.els.generateBtn?.addEventListener('click', () => this.generate());
      this.els.cancelBtn?.addEventListener('click', () => this.cancelProcessing());
      this.els.saveLibBtn?.addEventListener('click', () => this.saveToLibrary());
      this.els.saveGalleryBtn?.addEventListener('click', () => this.saveToGallery());
      this.els.downloadBtn?.addEventListener('click', () => this.downloadResult());
      this.els.shareBtn?.addEventListener('click', () => this.shareResult());

      // Canvas / video seeked live render
      this.els.video?.addEventListener('seeked', () => {
        if (!this.playing) {
          Editor.renderPreview();
        }
      });
      this.els.video?.addEventListener('loadeddata', () => {
        if (this.mode === 'video') Editor.renderPreview();
      });
    },

    highlightTab() {
      this.els.tabs?.querySelectorAll('[data-ws-tab]').forEach(b => {
        const on = b.dataset.wsTab === this.activeTab;
        b.style.background = on ? '#132a3e' : '#182233';
        b.style.borderColor = on ? '#00d2ff' : '#2e3e5c';
        b.style.color = on ? '#7dd3fc' : '#cbd5e1';
      });
    },

    async openVideo(file) {
      const token = ++this.loadToken;
      this.stopPlayback();
      this.cleanupMedia();

      this.mode = 'video';
      this.media = {
        file,
        name: file.name || 'video',
        size: file.size || 0,
        width: 0,
        height: 0,
        duration: 0,
        fps: 24
      };
      this.decodedFrames = null;
      this.result = null;
      this.activeTab = 'transform';
      Editor.resetForNewMedia();
      this._resetSettingsForMedia();

      this.els.outputCard.style.display = 'none';
      this.els.trimCard.style.display = 'block';
      this.els.badge.textContent = 'Loading video...';
      this.els.generateBtn.disabled = true;

      const url = URL.createObjectURL(file);
      this._objectUrl = url;

      const v = this.els.video;
      v.src = url;
      v.loop = false;
      v.muted = true;
      v.playsInline = true;

      try {
        await new Promise((resolve, reject) => {
          if (v.readyState >= 1 && v.videoWidth) return resolve();
          const onMeta = () => { cleanup(); resolve(); };
          const onErr = () => { cleanup(); reject(new Error('Video load failed')); };
          const cleanup = () => {
            v.removeEventListener('loadedmetadata', onMeta);
            v.removeEventListener('error', onErr);
          };
          v.addEventListener('loadedmetadata', onMeta);
          v.addEventListener('error', onErr);
          setTimeout(() => { cleanup(); reject(new Error('Video metadata timeout')); }, 15000);
        });

        if (token !== this.loadToken) return;

        const width = v.videoWidth;
        const height = v.videoHeight;
        const duration = isFinite(v.duration) ? v.duration : 0;
        if (!width || !height || !duration) throw new Error('Invalid video metadata');

        let fps = 24;
        try { fps = await Engine.probeVideoFps(v); } catch (e) {}
        if (token !== this.loadToken) return;

        this.media.width = width;
        this.media.height = height;
        this.media.duration = duration;
        this.media.fps = fps;

        try { v.currentTime = 0; } catch (e) {}

        this.els.badge.textContent = `${width}×${height} · ${Time.fmtTimePrecise(duration)} · ${Math.round(fps)} fps`;

        if (this.trimTimeline) {
          this.trimTimeline.destroy();
          this.trimTimeline = null;
        }

        this.trimTimeline = new TrimTL(this.els.trimHost, {
          videoEl: v,
          fps,
          duration,
          startSec: 0,
          endSec: Math.min(duration, 2),
          onScrub: (t) => this.seekVideoTo(t),
          onLoopPreview: (active) => {
            if (active) {
              this.playing = false;
              this.startVideoRangeLoop();
            } else {
              this.stopPlayback();
            }
          },
          onChange: (r) => {
            this.trimState = r;
            this.computeEstimate();
          }
        }).mount();

        this.trimTimeline.setDuration(duration, fps);
        const defEnd = Math.min(duration, Math.max(0.5, Math.min(2, duration)));
        this.trimTimeline.setRange(0, defEnd, false);
        this.trimState = this.trimTimeline.getRange();

        Editor.init(this);
        this.highlightTab();
        Tools.render(this.activeTab);
        Editor.renderPreview();
        this.refreshInteractiveLayer();
        this.computeEstimate();
        this.els.generateBtn.disabled = false;
      } catch (err) {
        console.error(err);
        this.els.badge.textContent = '❌ ' + err.message;
        if (window.App?.toast) App.toast('Video load failed: ' + err.message, 'error');
      }
    },

    async openGif(file, intent = 'editor') {
      const token = ++this.loadToken;
      this.stopPlayback();
      this.cleanupMedia();

      this.mode = 'gif';
      this.media = {
        file,
        name: file.name || 'animation.gif',
        size: file.size || 0,
        width: 0,
        height: 0,
        duration: 0,
        fps: 10
      };
      this.result = null;
      this.activeTab = 'transform';
      Editor.resetForNewMedia();
      this._resetSettingsForMedia();

      this.els.outputCard.style.display = 'none';
      this.els.badge.textContent = 'Decoding GIF frames...';
      this.els.generateBtn.disabled = true;

      try {
        const decoded = await Engine.decodeGif(file);
        if (token !== this.loadToken) return;
        if (!decoded || !decoded.frames || !decoded.frames.length || !decoded.width || !decoded.height) {
          throw new Error('Invalid or empty GIF');
        }

        for (const f of decoded.frames) {
          if (!f.width) f.width = decoded.width;
          if (!f.height) f.height = decoded.height;
          if (!f.delayCS) f.delayCS = 4;
        }

        this.decodedFrames = decoded.frames;
        this.currentFrameIndex = 0;

        const totalCS = decoded.frames.reduce((a, f) => a + (f.delayCS || 4), 0);
        const duration = Math.max(0.01, totalCS / 100);
        const fps = decoded.frames.length / duration;

        this.media.width = decoded.width;
        this.media.height = decoded.height;
        this.media.duration = duration;
        this.media.fps = Math.max(1, Math.round(fps));

        this.els.badge.textContent = `${decoded.width}×${decoded.height} · ${decoded.frames.length} frames · ${Time.fmtTimePrecise(duration)}`;

        if (this.trimTimeline) {
          this.trimTimeline.destroy();
          this.trimTimeline = null;
        }
        this.els.trimCard.style.display = 'none';

        Editor.init(this);
        this.highlightTab();
        Tools.render(this.activeTab);
        Editor.renderPreview();
        this.refreshInteractiveLayer();
        this.computeEstimate();
        this.els.generateBtn.disabled = false;
      } catch (err) {
        console.error(err);
        this.els.badge.textContent = '❌ ' + err.message;
        if (window.App?.toast) App.toast('GIF decode failed: ' + err.message, 'error');
      }
    },

    seekVideoTo(t) {
      if (this.mode !== 'video' || !this.els.video) return;
      const v = this.els.video;
      const maxT = Math.max(0, (this.media?.duration || 0) - 0.02);
      const target = Math.max(0, Math.min(maxT, t));
      try {
        v.currentTime = target;
      } catch (e) {}
      if (this.playing) {
        this.els.video.pause();
        this.playing = false;
        this.updatePlayButton();
        this.trimTimeline?.setPlaying(false);
      }
      // Render on next frame after seek
      requestAnimationFrame(() => {
        Editor.renderPreview();
        this.trimTimeline?.setPlayhead(target);
      });
    },

    updatePlayButton() {
      if (this.els.playToggle) {
        this.els.playToggle.textContent = this.playing ? '⏸' : '▶';
      }
    },

    togglePlay() {
      if (this.playing) {
        this.stopPlayback();
        Editor.renderPreview();
        this.refreshInteractiveLayer();
        return;
      }
      if (this.mode === 'video') {
        this.startVideoRangeLoop();
      } else if (this.mode === 'gif') {
        this.startGifLoop();
      }
    },

    async startVideoRangeLoop() {
      if (this.mode !== 'video' || !this.els.video) return;
      const st = Editor.state || Editor.defaultEditState();

      // If reverse or boomerang requested, use captured low-res preview frames for smooth live reverse/boomerang
      if (st.reverse || st.boomerang) {
        this.playing = true;
        this.updatePlayButton();
        this.trimTimeline?.setPlaying(true);
        this.refreshInteractiveLayer();
        try {
          if (!this._reversePreviewCache) {
            const range = this.trimTimeline ? this.trimTimeline.getRange() : this.trimState;
            const dur = Math.min(8, Math.max(0.2, range.endSec - range.startSec));
            const start = range.startSec;
            const end = Math.min(range.endSec, start + dur);
            this.els.playToggle.textContent = '⏳';
            const captured = await this.captureLowResPreviewFrames(start, end, 12);
            if (captured && captured.frames.length) {
              this._reversePreviewCache = captured.frames;
            }
          }
          if (this.playing && this._reversePreviewCache) {
            this._playFramesLoop(this._reversePreviewCache, st);
            return;
          }
        } catch (e) {}
      }

      // Normal forward loop using video element
      const v = this.els.video;
      const range = this.trimTimeline ? this.trimTimeline.getRange() : this.trimState;
      const start = range.startSec;
      const end = Math.max(start + 0.05, range.endSec);

      if (v.currentTime < start || v.currentTime >= end - 0.02) {
        v.currentTime = start;
      }
      try { v.playbackRate = Math.max(0.25, Math.min(4, Number(st.speed) || 1)); } catch (e) {}

      this.playing = true;
      this.updatePlayButton();
      this.trimTimeline?.setPlaying(true);
      this.refreshInteractiveLayer();

      try { await v.play(); } catch (e) {}

      const step = () => {
        if (!this.playing || this.mode !== 'video') return;
        const live = this.trimTimeline ? this.trimTimeline.getRange() : this.trimState;
        const start = live.startSec, end = Math.max(start + 0.05, live.endSec);
        const cur = v.currentTime;
        if (cur >= end - 0.025 || cur < start - 0.15) {
          try { v.currentTime = start; } catch (e) {}
        }
        this.trimTimeline?.setPlayhead(cur);
        Editor.renderPreview({ forceUncropped: false });
        this._raf = requestAnimationFrame(step);
      };
      this._raf = requestAnimationFrame(step);
    },

    async captureLowResPreviewFrames(startSec, endSec, fps = 12) {
      if (this.mode !== 'video' || !this.media?.file) return null;
      const v = this.els.video;
      const wasTime = v.currentTime;
      const w = this.media.width, h = this.media.height;
      const maxSide = 420;
      const scale = Math.min(1, maxSide / Math.max(w, h));
      const pw = Math.max(2, Math.round(w * scale));
      const ph = Math.max(2, Math.round(h * scale));

      const canvas = document.createElement('canvas');
      canvas.width = pw;
      canvas.height = ph;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });

      const total = Math.max(2, Math.min(120, Math.round((endSec - startSec) * fps)));
      const frames = [];

      const seekTo = (sec) => new Promise((resolve) => {
        let done = false;
        const finish = () => { if (!done) { done = true; v.removeEventListener('seeked', finish); resolve(); } };
        v.addEventListener('seeked', finish);
        try { v.currentTime = Math.max(0, Math.min(this.media.duration - 0.02, sec)); } catch (e) { finish(); }
        setTimeout(finish, 300);
      });

      const wasPaused = v.paused;
      try { v.pause(); } catch (e) {}

      for (let i = 0; i < total; i++) {
        const t = startSec + ((endSec - startSec) * i) / Math.max(1, total - 1);
        await seekTo(t);
        ctx.drawImage(v, 0, 0, pw, ph);
        const id = ctx.getImageData(0, 0, pw, ph);
        frames.push({
          index: i,
          rgba: new Uint8ClampedArray(id.data),
          width: pw,
          height: ph,
          delayCS: Math.max(2, Math.round(100 / fps)),
          srcW: w,
          srcH: h
        });
      }

      try { v.currentTime = wasTime; if (!wasPaused) v.play().catch(() => {}); } catch (e) {}
      return { frames };
    },

    _playFramesLoop(frames, st) {
      this.stopPlaybackInternal();
      this.playing = true;
      this.updatePlayButton();
      let order = frames.slice();
      if (st.reverse) order.reverse();

      const buildSequence = () => {
        if (st.boomerang) {
          return order.concat(order.slice(0, -1).reverse());
        }
        return order;
      };
      const seq = buildSequence();
      const speed = Math.max(0.25, Number(st.speed) || 1);
      let idx = 0;
      let last = performance.now();

      const tick = (now) => {
        if (!this.playing) return;
        const frame = seq[idx % seq.length];
        const delay = Math.max(20, ((frame.delayCS || 8) * 10) / speed);
        if (now - last >= delay) {
          last = now;
          idx++;
          // Render low-res frame scaled to media dimensions via Editor live render
          const srcCanvas = this._scratchSrc || document.createElement('canvas');
          this._scratchSrc = srcCanvas;
          srcCanvas.width = frame.width;
          srcCanvas.height = frame.height;
          srcCanvas.getContext('2d').putImageData(
            new ImageData(new Uint8ClampedArray(frame.rgba), frame.width, frame.height),
            0,
            0
          );
          Editor.renderToCanvas(this.canvas, srcCanvas, frame.width, frame.height, { forceUncropped: false });
        }
        this._raf = requestAnimationFrame(tick);
      };
      this._raf = requestAnimationFrame(tick);
    },

    startGifLoop() {
      if (this.mode !== 'gif' || !this.decodedFrames?.length) return;
      this.stopPlaybackInternal();
      this.playing = true;
      this.updatePlayButton();
      this.refreshInteractiveLayer();

      const st = Editor.state || Editor.defaultEditState();
      let baseOrder = (st.frameOrder && st.frameOrder.length)
        ? st.frameOrder.map(i => this.decodedFrames[i]).filter(Boolean)
        : this.decodedFrames.slice();

      if (st.reverse) baseOrder = baseOrder.slice().reverse();
      const seq = st.boomerang
        ? baseOrder.concat(baseOrder.slice(0, -1).reverse())
        : baseOrder;

      if (!seq.length) return;
      const speed = Math.max(0.25, Number(st.speed) || 1);
      let idx = 0;
      let last = performance.now();

      const tick = (now) => {
        if (!this.playing) return;
        const f = seq[idx % seq.length];
        const delay = Math.max(20, ((f.delayCS || 4) * 10) / speed);
        if (now - last >= delay) {
          last = now;
          this.currentFrameIndex = (idx % seq.length);
          idx++;
          // Render directly from seq[idx]
          const cur = seq[(idx - 1) % seq.length];
          const srcCanvas = this._scratchSrc || document.createElement('canvas');
          this._scratchSrc = srcCanvas;
          srcCanvas.width = cur.width;
          srcCanvas.height = cur.height;
          srcCanvas.getContext('2d').putImageData(
            new ImageData(new Uint8ClampedArray(cur.rgba), cur.width, cur.height),
            0,
            0
          );
          Editor.renderToCanvas(this.canvas, srcCanvas, cur.width, cur.height, { forceUncropped: false });
          this.updateFrameBadge();
        }
        this._raf = requestAnimationFrame(tick);
      };
      this._raf = requestAnimationFrame(tick);
    },

    stopPlaybackInternal() {
      if (this._raf) cancelAnimationFrame(this._raf);
      this._raf = 0;
      this.playing = false;
      if (this.mode === 'video' && this.els.video) {
        try { this.els.video.pause(); } catch (e) {}
      }
      this.updatePlayButton();
      this.trimTimeline?.setPlaying(false);
    },

    stopPlayback() {
      this.stopPlaybackInternal();
      this._reversePreviewCache = null;
    },

    restartPlaybackIfNeeded() {
      if (!this.playing) return;
      this.stopPlayback();
      this.togglePlay();
    },

    updateFrameBadge() {
      if (!this.els.badge || this.mode !== 'gif') return;
      const f = this.decodedFrames?.[this.currentFrameIndex];
      this.els.badge.textContent = `${this.media.width}×${this.media.height} · Frame ${this.currentFrameIndex + 1}/${this.decodedFrames.length} · ${(f?.delayCS || 4) * 10}ms`;
    },

    updateUndoRedoButtons() {
      if (this.els.undoBtn) this.els.undoBtn.disabled = Editor.undoStack.length <= 1;
      if (this.els.redoBtn) this.els.redoBtn.disabled = Editor.redoStack.length === 0;
    },

    refreshToolPanel() {
      Tools.render(this.activeTab);
    },

    // ---------------- Interactive Overlay Layer (Manual Crop / PanZoom / Sticker Drag / Redact Draw) ----------------
    refreshInteractiveLayer() {
      const layer = this.interactiveLayer;
      if (!layer) return;
      layer.innerHTML = '';

      const Ed = Editor;
      const st = Ed.state;
      if (!st) return;

      // In GIF mode, trim card hidden; still allow live editing on canvas

      if (this.activeTab === 'transform' && Ed.uiMode === 'crop' && !this.playing) {
        // Crop box overlay
        const crop = st.crop || { x: 0, y: 0, w: 1, h: 1 };
        const box = document.createElement('div');
        box.style.cssText = `position:absolute;left:${crop.x * 100}%;top:${crop.y * 100}%;width:${crop.w * 100}%;height:${crop.h * 100}%;border:2px solid #ff2a85;box-sizing:border-box;box-shadow:0 0 0 9999px rgba(0,0,0,0.55);pointer-events:auto;touch-action:none;cursor:move;z-index:3;`;
        box.innerHTML = `
          <div style="position:absolute;left:33.33%;top:0;bottom:0;width:1px;background:rgba(255,255,255,0.35);pointer-events:none"></div>
          <div style="position:absolute;left:66.66%;top:0;bottom:0;width:1px;background:rgba(255,255,255,0.35);pointer-events:none"></div>
          <div style="position:absolute;top:33.33%;left:0;right:0;height:1px;background:rgba(255,255,255,0.35);pointer-events:none"></div>
          <div style="position:absolute;top:66.66%;left:0;right:0;height:1px;background:rgba(255,255,255,0.35);pointer-events:none"></div>
        `;

        const handles = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
        handles.forEach(h => {
          const hd = document.createElement('div');
          const size = 22;
          let css = 'position:absolute;width:14px;height:14px;background:#7b2ff7;border:2px solid #fff;border-radius:4px;touch-action:none;z-index:5;';
          if (h === 'nw') css += 'left:-7px;top:-7px;cursor:nwse-resize;';
          if (h === 'n') css += 'left:50%;top:-7px;transform:translateX(-50%);cursor:ns-resize;';
          if (h === 'ne') css += 'right:-7px;top:-7px;cursor:nesw-resize;';
          if (h === 'e') css += 'right:-7px;top:50%;transform:translateY(-50%);cursor:ew-resize;';
          if (h === 'se') css += 'right:-7px;bottom:-7px;cursor:nwse-resize;';
          if (h === 's') css += 'left:50%;bottom:-7px;transform:translateX(-50%);cursor:ns-resize;';
          if (h === 'sw') css += 'left:-7px;bottom:-7px;cursor:nesw-resize;';
          if (h === 'w') css += 'left:-7px;top:50%;transform:translateY(-50%);cursor:ew-resize;';
          hd.style.cssText = css;
          hd.dataset.handle = h;
          hd.addEventListener('pointerdown', (e) => {
            e.stopPropagation();
            e.preventDefault();
            const startX = e.clientX, startY = e.clientY;
            const rect = layer.getBoundingClientRect();
            const orig = { ...st.crop };
            const move = (ev) => {
              const dx = (ev.clientX - startX) / rect.width;
              const dy = (ev.clientY - startY) / rect.height;
              let { x, y, w, h: ch } = orig;
              let nx = x, ny = y, nw = w, nh = ch;

              if (h.includes('w')) { nx = Math.min(x + dx, x + w - 0.05); nw = w + (x - nx); }
              if (h.includes('e')) { nw = Math.max(0.05, Math.min(1 - x, w + dx)); }
              if (h.includes('n')) { ny = Math.min(y + dy, y + ch - 0.05); nh = ch + (y - ny); }
              if (h.includes('s')) { nh = Math.max(0.05, Math.min(1 - y, ch + dy)); }

              nx = Math.max(0, Math.min(1 - 0.05, nx));
              ny = Math.max(0, Math.min(1 - 0.05, ny));
              nw = Math.max(0.05, Math.min(1 - nx, nw));
              nh = Math.max(0.05, Math.min(1 - ny, nh));

              // Aspect lock if chosen
              if (st.aspect && st.aspect !== 'free') {
                const media = this.media || { width: 1, height: 1 };
                const parts = st.aspect.split(':').map(Number);
                const ratio = parts[0] / parts[1];
                const srcRatio = media.width / media.height;
                const targetNormWOverH = ratio / srcRatio; // normalized w/h ratio
                if (h.includes('e') || h.includes('w')) {
                  nh = Math.max(0.05, Math.min(1 - ny, nw / targetNormWOverH));
                } else if (h.includes('n') || h.includes('s')) {
                  nw = Math.max(0.05, Math.min(1 - nx, nh * targetNormWOverH));
                }
              }

              st.crop = { x: nx, y: ny, w: nw, h: nh };
              Ed.renderPreview();
              this.computeEstimate();
              // update box directly for smooth drag
              box.style.left = (nx * 100) + '%';
              box.style.top = (ny * 100) + '%';
              box.style.width = (nw * 100) + '%';
              box.style.height = (nh * 100) + '%';
            };
            const up = () => {
              window.removeEventListener('pointermove', move);
              window.removeEventListener('pointerup', up);
              window.removeEventListener('pointercancel', up);
              Ed.pushHistory();
              this.refreshToolPanel();
              this.refreshInteractiveLayer();
            };
            window.addEventListener('pointermove', move);
            window.addEventListener('pointerup', up);
            window.addEventListener('pointercancel', up);
          });
          box.appendChild(hd);
        });

        // Drag inside box to move crop
        box.addEventListener('pointerdown', (e) => {
          if (e.target !== box) return;
          e.preventDefault();
          e.stopPropagation();
          const startX = e.clientX, startY = e.clientY;
          const rect = layer.getBoundingClientRect();
          const orig = { ...st.crop };
          const move = (ev) => {
            const dx = (ev.clientX - startX) / rect.width;
            const dy = (ev.clientY - startY) / rect.height;
            const nx = Math.max(0, Math.min(1 - orig.w, orig.x + dx));
            const ny = Math.max(0, Math.min(1 - orig.h, orig.y + dy));
            st.crop = { x: nx, y: ny, w: orig.w, h: orig.h };
            box.style.left = (nx * 100) + '%';
            box.style.top = (ny * 100) + '%';
            Ed.renderPreview();
            this.computeEstimate();
          };
          const up = () => {
            window.removeEventListener('pointermove', move);
            window.removeEventListener('pointerup', up);
            window.removeEventListener('pointercancel', up);
            Ed.pushHistory();
            this.refreshToolPanel();
            this.refreshInteractiveLayer();
          };
          window.addEventListener('pointermove', move);
          window.addEventListener('pointerup', up);
          window.addEventListener('pointercancel', up);
        });

        layer.appendChild(box);
        return;
      }

      if (this.activeTab === 'transform' && Ed.uiMode === 'panzoom' && !this.playing) {
        // Drag to pan + wheel/pinch zoom live
        layer.style.cursor = 'grab';
        const onDown = (e) => {
          e.preventDefault();
          const startX = e.clientX, startY = e.clientY;
          const rect = layer.getBoundingClientRect();
          const origPanX = st.panX || 0;
          const origPanY = st.panY || 0;
          const zoom = st.zoom || 1;
          const move = (ev) => {
            const dx = (ev.clientX - startX) / rect.width;
            const dy = (ev.clientY - startY) / rect.height;
            st.panX = Math.max(-1, Math.min(1, origPanX + dx * zoom));
            st.panY = Math.max(-1, Math.min(1, origPanY + dy * zoom));
            Ed.renderPreview();
          };
          const up = () => {
            window.removeEventListener('pointermove', move);
            window.removeEventListener('pointerup', up);
            window.removeEventListener('pointercancel', up);
            Ed.pushHistory();
            this.refreshToolPanel();
          };
          window.addEventListener('pointermove', move);
          window.addEventListener('pointerup', up);
          window.addEventListener('pointercancel', up);
        };
        layer.addEventListener('pointerdown', onDown);
        layer.addEventListener('wheel', (e) => {
          e.preventDefault();
          const factor = e.deltaY < 0 ? 1.08 : 0.92;
          st.zoom = Math.max(1, Math.min(4, (st.zoom || 1) * factor));
          Ed.renderPreview();
          this.refreshToolPanel();
        }, { passive: false });
        return;
      }

      if (this.activeTab === 'overlay' && !this.playing) {
        const overlays = st.overlays || [];
        overlays.forEach((ov) => {
          const el = document.createElement('div');
          const isSel = Ed.selectedOverlayId === ov.id;
          el.style.cssText = `position:absolute;left:${(ov.x || 0.5) * 100}%;top:${(ov.y || 0.5) * 100}%;transform:translate(-50%,-50%);padding:4px 6px;border:1px ${isSel ? 'solid #00d2ff' : 'dashed rgba(255,255,255,0.4)'};border-radius:6px;background:${isSel ? 'rgba(0,210,255,0.12)' : 'transparent'};font-size:11px;color:#fff;pointer-events:auto;touch-action:none;cursor:move;white-space:nowrap;z-index:4;`;
          el.textContent = ov.type === 'text' ? ov.text : '🖼️';
          el.addEventListener('pointerdown', (e) => {
            e.preventDefault();
            e.stopPropagation();
            Ed.selectedOverlayId = ov.id;
            Ed.renderPreview();
            this.refreshToolPanel();
            const rect = layer.getBoundingClientRect();
            const startX = e.clientX, startY = e.clientY;
            const origX = ov.x || 0.5, origY = ov.y || 0.5;
            const move = (ev) => {
              ov.x = Math.max(0, Math.min(1, origX + (ev.clientX - startX) / rect.width));
              ov.y = Math.max(0, Math.min(1, origY + (ev.clientY - startY) / rect.height));
              el.style.left = (ov.x * 100) + '%';
              el.style.top = (ov.y * 100) + '%';
              Ed.renderPreview();
            };
            const up = () => {
              window.removeEventListener('pointermove', move);
              window.removeEventListener('pointerup', up);
              window.removeEventListener('pointercancel', up);
              Ed.pushHistory();
              this.refreshInteractiveLayer();
            };
            window.addEventListener('pointermove', move);
            window.addEventListener('pointerup', up);
            window.addEventListener('pointercancel', up);
          });
          layer.appendChild(el);
        });
        return;
      }

      if (this.activeTab === 'redact' && !this.playing) {
        // Allow drawing new redaction by dragging on layer
        layer.style.cursor = 'crosshair';
        layer.addEventListener('pointerdown', (e) => {
          if (e.target !== layer) return;
          e.preventDefault();
          const rect = layer.getBoundingClientRect();
          const x0 = (e.clientX - rect.left) / rect.width;
          const y0 = (e.clientY - rect.top) / rect.height;
          const modeSel = this.toolPanelEl?.querySelector('[data-redact-mode]');
          const mode = modeSel ? modeSel.value : 'pixelate';

          const ghost = document.createElement('div');
          ghost.style.cssText = 'position:absolute;border:1.5px dashed #00d2ff;background:rgba(0,210,255,0.15);pointer-events:none;z-index:5';
          layer.appendChild(ghost);

          const move = (ev) => {
            const x1 = Math.max(0, Math.min(1, (ev.clientX - rect.left) / rect.width));
            const y1 = Math.max(0, Math.min(1, (ev.clientY - rect.top) / rect.height));
            const x = Math.min(x0, x1), y = Math.min(y0, y1);
            const w = Math.max(0.02, Math.abs(x1 - x0)), h = Math.max(0.02, Math.abs(y1 - y0));
            ghost.style.left = (x * 100) + '%';
            ghost.style.top = (y * 100) + '%';
            ghost.style.width = (w * 100) + '%';
            ghost.style.height = (h * 100) + '%';
          };
          const up = (ev) => {
            window.removeEventListener('pointermove', move);
            window.removeEventListener('pointerup', up);
            window.removeEventListener('pointercancel', up);
            const x1 = Math.max(0, Math.min(1, (ev.clientX - rect.left) / rect.width));
            const y1 = Math.max(0, Math.min(1, (ev.clientY - rect.top) / rect.height));
            const x = Math.min(x0, x1), y = Math.min(y0, y1);
            const w = Math.abs(x1 - x0), h = Math.abs(y1 - y0);
            ghost.remove();
            if (w > 0.02 && h > 0.02) {
              st.redactions = st.redactions || [];
              st.redactions.push({ id: 'rd_' + Date.now(), mode, x, y, w, h });
              Ed.pushHistory();
              Ed.renderPreview();
              this.refreshToolPanel();
              this.refreshInteractiveLayer();
            }
          };
          window.addEventListener('pointermove', move);
          window.addEventListener('pointerup', up);
          window.addEventListener('pointercancel', up);
        });
        return;
      }
    },

    _scaleFrames(prepared, scale) {
      const w = Math.max(2, Math.round(prepared.width * scale));
      const h = Math.max(2, Math.round(prepared.height * scale));
      const src = document.createElement('canvas');
      src.width = prepared.width;
      src.height = prepared.height;
      const dst = document.createElement('canvas');
      dst.width = w;
      dst.height = h;
      const sctx = src.getContext('2d');
      const dctx = dst.getContext('2d', { willReadFrequently: true });
      for (const f of prepared.frames) {
        sctx.putImageData(new ImageData(f.rgba, prepared.width, prepared.height), 0, 0);
        dctx.drawImage(src, 0, 0, w, h);
        f.rgba = dctx.getImageData(0, 0, w, h).data;
        f.width = w;
        f.height = h;
      }
      prepared.width = w;
      prepared.height = h;
    },

    syncOutputOptions() {
      const mode = this.els.resMode?.value || 'original';
      let cap = this.output.resolutionCap || 0;
      if (mode === 'cap1080') cap = 1080;
      else if (mode === 'cap720') cap = 720;
      else if (mode === 'cap480') cap = 480;
      else if (mode === 'custom') {
        if (!cap) cap = Number(window.prompt('Max side in pixels (e.g. 1280):', '1280')) || 0;
      } else if (mode === 'original') cap = 0;

      this.output.preserveOriginal = mode === 'original';
      this.output.resolutionCap = cap;
      this.output.targetSizeMB = Math.max(0, parseFloat(this.els.targetMb?.value) || 0);
      this.output.ditherMode = this.els.dither?.value || 'anchored_hybrid';
      this.output.lossy = true;
      this.output.loop = 0;

      const mode2 = this.els.fpsMode?.value || 'original';
      const chosen = mode2 === 'custom' ? parseFloat(this.els.fpsCustom?.value) : parseFloat(mode2);
      this.output.fps = chosen > 0 ? Math.max(1, Math.min(50, Math.round(chosen))) : 0; // 0 = original
    },

    getEffectiveOutputDims() {
      let w = this.media?.width || 640;
      let h = this.media?.height || 360;
      const st = Editor.state || Editor.defaultEditState();
      const crop = st.crop || { x: 0, y: 0, w: 1, h: 1 };
      w = Math.max(2, Math.round(w * crop.w));
      h = Math.max(2, Math.round(h * crop.h));
      if (st.rotate === 90 || st.rotate === 270) [w, h] = [h, w];

      if (this.output.resolutionCap > 0) {
        const maxSide = Math.max(w, h);
        if (maxSide > this.output.resolutionCap) {
          const scale = this.output.resolutionCap / maxSide;
          w = Math.max(2, Math.round(w * scale));
          h = Math.max(2, Math.round(h * scale));
        }
      }
      return { width: w, height: h };
    },

    _sourceFps() {
      return Math.max(1, this.media?.fps || 24);
    },

    // Selected FPS, never above the source (extra frames would only be duplicates)
    _outFps() {
      const src = Math.min(50, this._sourceFps());
      return this.output.fps > 0 ? Math.min(this.output.fps, src) : src;
    },

    _resetSettingsForMedia() {
      this.output.fps = 0;
      if (this.els.fpsMode) this.els.fpsMode.value = 'original';
      if (this.els.fpsCustom) this.els.fpsCustom.value = '';
      if (this.els.fpsCustomField) this.els.fpsCustomField.style.display = 'none';
      clearTimeout(this._estTimer);
      this._estimate = null;
    },

    // Drop frames to reach a lower FPS while keeping the same total duration
    _resample(frames, fps) {
      const step = 100 / fps;
      const out = [];
      let t = 0;
      let next = 0;
      for (const f of frames) {
        const delay = f.delayCS || 4;
        if (t + 0.001 >= next || !out.length) {
          out.push(Object.assign({}, f, { delayCS: delay }));
          next += step;
        } else {
          out[out.length - 1].delayCS += delay;
        }
        t += delay;
      }
      return out;
    },

    _gifOrder() {
      const st = Editor.state;
      return st.frameOrder && st.frameOrder.length
        ? st.frameOrder.map(i => this.decodedFrames[i]).filter(Boolean)
        : this.decodedFrames;
    },

    // Frame count, duration and size that the export will have (before target size)
    _exportPlan() {
      const st = Editor.state || Editor.defaultEditState();
      const speed = Math.max(0.25, st.speed || 1);
      let frames, duration, src;

      if (this.mode === 'video') {
        const range = this.trimState || { durationSec: 1 };
        frames = Math.max(1, Math.min(1800, Math.round(range.durationSec * this._outFps())));
        duration = range.durationSec;
        src = Engine.planSize(this.media.width, this.media.height, frames);
      } else {
        const order = this._gifOrder();
        duration = order.reduce((a, f) => a + (f.delayCS || 4), 0) / 100;
        frames = this.output.fps > 0 && this.output.fps < this._sourceFps()
          ? this._resample(order, this._outFps()).length
          : order.length;
        src = { width: this.media.width, height: this.media.height, memoryLimited: false };
      }
      if (st.boomerang) {
        frames = Math.max(1, frames * 2 - 1);
        duration *= 2;
      }

      const crop = st.crop || { x: 0, y: 0, w: 1, h: 1 };
      let width = Math.max(2, Math.round(src.width * crop.w));
      let height = Math.max(2, Math.round(src.height * crop.h));
      if (st.rotate === 90 || st.rotate === 270) [width, height] = [height, width];
      const cap = this.output.resolutionCap;
      if (cap > 0 && Math.max(width, height) > cap) {
        const k = cap / Math.max(width, height);
        width = Math.max(2, Math.round(width * k));
        height = Math.max(2, Math.round(height * k));
      }
      return { frames, duration: duration / speed, width, height, memoryLimited: src.memoryLimited };
    },

    // Longest side of the source to decode, so the cropped output ends up at outputSide
    _decodeSide(outputSide) {
      const crop = Editor.state.crop || { w: 1, h: 1 };
      const side = Math.max(this.media.width * crop.w, this.media.height * crop.h);
      const k = Math.min(1, outputSide / side);
      return Math.round(Math.max(this.media.width, this.media.height) * k);
    },

    // Encode short bursts of real frames with the current settings and extrapolate
    async _sampleSize(plan, outputSide, isStale) {
      const fps = this._outFps();
      const burst = 4;
      let first = 0;
      let delta = 0;
      let samples = 0;
      let deltas = 0;

      for (const pos of [0.15, 0.5, 0.85]) {
        let source, srcW, srcH;
        if (this.mode === 'video') {
          const { startSec, endSec } = this.trimState;
          const len = Math.min(endSec - startSec, burst / fps);
          const t = startSec + Math.max(0, endSec - startSec - len) * pos;
          const decoded = await Engine.decodeVideoRangeMain(this.media.file, {
            startSec: t,
            endSec: t + len,
            fps,
            maxFrames: burst,
            maxSide: this._decodeSide(outputSide),
            isCancelled: isStale
          });
          source = decoded.frames;
          srcW = decoded.width;
          srcH = decoded.height;
        } else {
          let order = this._gifOrder();
          if (fps < this._sourceFps()) order = this._resample(order, fps);
          const i = Math.floor(Math.max(0, order.length - burst) * pos);
          source = order.slice(i, i + burst);
          srcW = this.media.width;
          srcH = this.media.height;
        }
        if (isStale()) return null;

        // Apply edits without changing frame order (only these few frames)
        const saved = Editor.state;
        const transformed = source.map(f => {
          const out = Editor.transformRGBA(f.rgba, srcW, srcH);
          return { rgba: out.rgba, width: out.width, height: out.height, delayCS: f.delayCS || 4 };
        });
        const prepared = { frames: transformed, width: transformed[0].width, height: transformed[0].height };
        if (Math.max(prepared.width, prepared.height) > outputSide + 1) {
          this._scaleFrames(prepared, outputSide / Math.max(prepared.width, prepared.height));
        }
        if (saved !== Editor.state || isStale()) return null;

        const encode = (frames) => Engine.encodeFramesToGif(frames, {
          width: prepared.width,
          height: prepared.height,
          ditherMode: this.output.ditherMode,
          ditherStrength: this.output.ditherStrength,
          lossy: this.output.lossy,
          isolated: true
        });
        const one = await encode(prepared.frames.slice(0, 1));
        first += one.size;
        samples++;
        if (prepared.frames.length > 1) {
          const all = await encode(prepared.frames);
          delta += Math.max(0, all.size - one.size);
          deltas += prepared.frames.length - 1;
        }
        if (isStale()) return null;
      }

      return first / samples + (deltas ? delta / deltas : 0) * (plan.frames - 1);
    },

    async _measure(key) {
      const isStale = () => this._estimateKey() !== key || this.processing;
      const plan = this._exportPlan();
      let side = Math.max(plan.width, plan.height);
      let bytes = await this._sampleSize(plan, side, isStale);
      if (bytes == null) return null;

      // With a target size, find the resolution that fits and measure it again
      const target = this.output.targetSizeMB * 1024 * 1024;
      let reduced = false;
      for (let i = 0; target && bytes > target && side > 64 && i < 3; i++) {
        side = Math.max(64, Math.round(side * Math.sqrt(target / bytes) * 0.96));
        reduced = true;
        bytes = await this._sampleSize(plan, side, isStale);
        if (bytes == null) return null;
      }

      const k = Math.min(1, side / Math.max(plan.width, plan.height));
      return {
        key,
        bytes,
        side,
        reduced,
        width: Math.round(plan.width * k),
        height: Math.round(plan.height * k)
      };
    },

    _estimateKey() {
      if (!this.media) return '';
      const o = this.output;
      const r = this.trimState || {};
      return JSON.stringify([
        this._objectUrl || this.media.name, this.media.size, this.mode,
        this.mode === 'video' ? [r.startSec, r.endSec] : 0,
        Editor.state, o.fps, o.resolutionCap, o.targetSizeMB, o.ditherMode
      ], (k, v) => (k === 'image' ? undefined : v));
    },

    _renderEstimate() {
      if (!this.media || !this.els.estimate) return;
      const plan = this._exportPlan();
      const ready = this._estimate && this._estimate.key === this._estimateKey() ? this._estimate : null;
      const dims = ready || plan;
      const notes = [];
      if (plan.memoryLimited) notes.push('Resolution is reduced to fit phone memory. A shorter clip or lower FPS keeps more detail.');
      if (ready?.reduced) notes.push(`Resolution is reduced to fit the ${this.output.targetSizeMB} MB target.`);
      if (this.output.fps > this._sourceFps()) notes.push(`This source is ${Math.round(this._sourceFps())} fps, so a higher value is not used.`);

      let size = 'calculating…';
      if (ready) size = 'about ' + Bitrate.formatBytes(ready.bytes);
      else if (this._estimateFailed === this._estimateKey()) size = 'not available';

      this.els.estimate.innerHTML =
        `Original: <b>${this.media.width}×${this.media.height}</b> · Output: <b>${dims.width}×${dims.height}</b> · ` +
        `Duration: <b>${plan.duration.toFixed(2)}s</b> @ <b>${Math.round(this._outFps())} fps</b> · <b>${plan.frames}</b> frames<br>` +
        `Estimated size: <b>${size}</b> · Format: <b>GIF</b>` +
        notes.map(n => `<br><span style="color:#fbbf24">${n}</span>`).join('');
    },

    computeEstimate() {
      if (!this.media || !Editor.state) return;
      this._renderEstimate();
      clearTimeout(this._estTimer);
      this._estTimer = setTimeout(() => this._runEstimate(), 700);
    },

    // Only one measurement runs at a time; returns the result for the current settings
    async _runEstimate() {
      while (this._estJob) await this._estJob;
      if (!this.media || this.processing) return null;
      const key = this._estimateKey();
      if (this._estimate?.key === key) return this._estimate;

      let result = null;
      this._estJob = this._measure(key)
        .then(r => { result = r; })
        .catch(e => {
          if (e.name !== 'AbortError') {
            console.error(e);
            this._estimateFailed = key;
          }
        });
      await this._estJob;
      this._estJob = null;
      if (result) this._estimate = result;
      if (this.media) this._renderEstimate();
      return result;
    },

    async generate() {
      if (this.processing || !this.media) return;
      this.stopPlayback();
      this.cancelProcessing();
      this.syncOutputOptions();
      if (this.trimTimeline) this.trimState = this.trimTimeline.getRange();
      clearTimeout(this._estTimer);

      // With a target size, work out the right resolution before exporting
      let targetSide = 0;
      if (this.output.targetSizeMB > 0) {
        this.els.generateBtn.disabled = true;
        this.els.progressWrap.style.display = 'block';
        this.els.status.textContent = 'Calculating best resolution...';
        this.els.cancelBtn.style.display = 'none';
        const measured = await this._runEstimate();
        if (measured?.reduced) targetSide = measured.side;
        if (this.processing || !this.media) return;
      }
      this.processing = true;
      // Let a running size measurement stop before the export starts
      if (this._estJob) await this._estJob;
      const outFps = this._outFps();
      const sideCap = targetSide || this.output.resolutionCap;

      const token = ++this.loadToken;
      this.els.progressWrap.style.display = 'block';
      this.els.outputCard.style.display = 'none';
      this.els.progressFill.style.width = '1%';
      this.els.status.className = 'status-text';
      this.els.status.textContent = 'Preparing...';
      this.els.generateBtn.disabled = true;
      this.els.cancelBtn.style.display = '';

      if (window.App?.requestWakeLock) await App.requestWakeLock();

      const onProgress = ({ percent, message }) => {
        if (token !== this.loadToken) return;
        this.els.progressFill.style.width = Math.min(100, percent || 0).toFixed(1) + '%';
        if (message) this.els.status.textContent = message;
      };

      try {
        const Ed = Editor;
        const st = Ed.state;

        const hasComplexEdits =
          st.rotate !== 0 || st.flipH || st.flipV || st.zoom !== 1 ||
          st.panX !== 0 || st.panY !== 0 ||
          st.speed !== 1 || st.reverse || st.boomerang ||
          (st.filters && Object.entries(Ed.defaultEditState().filters).some(([k, v]) => st.filters[k] !== v)) ||
          (st.overlays && st.overlays.length) ||
          (st.redactions && st.redactions.length) ||
          (st.crop && (st.crop.w < 0.999 || st.crop.h < 0.999 || st.crop.x > 0.001 || st.crop.y > 0.001)) ||
          (st.frameOrder && st.frameOrder.length);

        const baseName = this.output.outputName || ((this.media.name || 'gifslab').replace(/\.[^.]+$/, '') + '_gifslab.gif');
        const filename = baseName.endsWith('.gif') ? baseName : baseName + '.gif';

        let res;

        if (this.mode === 'video' && !hasComplexEdits) {
          res = await Engine.generateVideoToGif(this.media.file, {
            startSec: this.trimState.startSec,
            endSec: this.trimState.endSec,
            fps: outFps,
            videoMeta: {
              duration: this.media.duration,
              width: this.media.width,
              height: this.media.height,
              fps: this.media.fps || 24
            },
            resolutionCap: sideCap,
            targetSizeMB: this.output.targetSizeMB,
            ditherMode: this.output.ditherMode,
            ditherStrength: this.output.ditherStrength,
            lossy: this.output.lossy,
            loop: 0,
            outputName: filename
          }, onProgress);
        } else {
          let srcFrames, srcW, srcH, fps, delaysCS;

          if (this.mode === 'gif') {
            srcFrames = this.decodedFrames;
            srcW = this.media.width;
            srcH = this.media.height;
            fps = this.media.fps || 10;
            delaysCS = srcFrames.map(f => f.delayCS || 4);
          } else {
            const decoded = await Engine.decodeVideoRangeMain(this.media.file, {
              startSec: this.trimState.startSec,
              endSec: this.trimState.endSec,
              fps: outFps,
              maxFrames: 1800,
              maxSide: sideCap > 0 ? this._decodeSide(sideCap) : 0,
              isCancelled: () => token !== this.loadToken
            }, (p) => onProgress({ percent: 5 + (p.percent || 0) * 0.2, message: p.message }));

            srcFrames = decoded.frames;
            srcW = decoded.width;
            srcH = decoded.height;
            fps = decoded.fps || 24;
            delaysCS = decoded.delaysCS;
          }

          const prepared = await Ed.prepareFramesForExport(srcFrames, srcW, srcH, fps, onProgress);

          // Apply the resolution cap to GIF sources too
          if (this.mode === 'gif' && outFps < this._sourceFps()) {
            prepared.frames = this._resample(prepared.frames, outFps);
          }
          const cap = sideCap;
          if (cap > 0 && Math.max(prepared.width, prepared.height) > cap) {
            this._scaleFrames(prepared, cap / Math.max(prepared.width, prepared.height));
          }

          const targetBytes = this.output.targetSizeMB * 1024 * 1024;
          for (let attempt = 0; ; attempt++) {
            if (token !== this.loadToken) return;
            res = await Engine.encodeFramesToGif(prepared.frames, {
              width: prepared.width,
              height: prepared.height,
              fps: Math.min(fps, outFps),
              delaysCS: prepared.frames.map(f => f.delayCS),
              loop: 0,
              ditherMode: this.output.ditherMode,
              ditherStrength: this.output.ditherStrength,
              lossy: this.output.lossy,
              filename
            }, onProgress);
            if (!targetBytes || res.size <= targetBytes * 1.05 || attempt >= 3) break;
            this._scaleFrames(prepared, Math.sqrt(targetBytes / res.size) * 0.95);
          }
        }

        if (token !== this.loadToken) return;

        this.result = res;
        this._resultUrl = URL.createObjectURL(res.blob);
        this.els.resultImg.src = this._resultUrl;
        this.els.outSize.textContent = Bitrate.formatBytes(res.size);
        this.els.outRes.textContent = `${res.width}×${res.height}`;
        this.els.outDur.textContent = (res.duration || 0).toFixed(2) + 's';
        this.els.outFps.textContent = Math.round(res.fps || 24);
        this.els.outFrames.textContent = String(res.frameCount || '—');
        this.els.outLoop.textContent = '∞';
        this.els.outputCard.style.display = 'block';
        this.els.progressFill.style.width = '100%';
        this.els.status.textContent = '✅ GIF generated (Loop ∞) · ' + Bitrate.formatBytes(res.size);

        if (window.App?.toast) App.toast('GIF ready: ' + Bitrate.formatBytes(res.size), 'success');
      } catch (err) {
        if (err.name === 'AbortError') {
          this.els.status.textContent = 'Cancelled.';
        } else {
          console.error(err);
          this.els.status.className = 'status-text err';
          this.els.status.textContent = '❌ ' + (err.message || 'Generation failed');
          if (window.App?.toast) App.toast('Generate failed: ' + err.message, 'error');
        }
      } finally {
        this.processing = false;
        this.els.generateBtn.disabled = false;
        this.els.cancelBtn.style.display = 'none';
        this.computeEstimate();
        if (window.App?.releaseWakeLock) App.releaseWakeLock();
      }
    },

    cancelProcessing() {
      if (this.processing) {
        if (Engine?.cancel) Engine.cancel();
        this.loadToken++;
        this.processing = false;
        if (this.els.generateBtn) this.els.generateBtn.disabled = false;
        if (this.els.status) this.els.status.textContent = 'Cancelled.';
      }
    },

    async saveToLibrary() {
      if (!this.result) return;
      const doSave = async (folderId) => {
        const id = await window.GifsLabIDB.savePreview(folderId, this.result.filename, this.result.blob, {
          duration: this.result.duration,
          previewDur: this.result.duration,
          fps: this.result.fps,
          width: this.result.width,
          height: this.result.height,
          format: 'gif',
          loop: 0,
          source: this.mode
        });
        if (window.App?.toast) App.toast('Saved to Library (folder #' + folderId + ')', 'success');
        return id;
      };

      if (window.App?.openFolderModal) {
        window.App.openFolderModal('save', doSave);
      } else {
        const name = prompt('Custom folder name:', 'My GIFs') || 'My GIFs';
        const folders = await window.GifsLabIDB.getFolders();
        const folder = folders.find(f => f.name === name);
        const fid = folder ? folder.id : await window.GifsLabIDB.createFolder(name);
        await doSave(fid);
      }
    },

    async saveToGallery() {
      if (!this.result) return;
      const customFolder = prompt('Gallery folder (leave blank for Movies/GifsLab):', '') || '';
      const bridge = window.GifsLabPhpBridge || window.EnginePhpBridge;
      if (bridge?.saveToGallery) {
        const res = await bridge.saveToGallery(this.result.blob, this.result.filename, customFolder);
        if (res && res.ok) {
          if (window.App?.toast) App.toast('Saved to Gallery: ' + (res.path || this.result.filename), 'success');
          return;
        }
      }
      if (window.App?.downloadBlob) await App.downloadBlob(this.result.blob, this.result.filename);
      else this.fallbackDownload();
    },

    downloadResult() {
      if (!this.result) return;
      if (window.App?.downloadBlob) return App.downloadBlob(this.result.blob, this.result.filename);
      this.fallbackDownload();
    },

    fallbackDownload() {
      if (!this._resultUrl) return;
      const a = document.createElement('a');
      a.href = this._resultUrl;
      a.download = this.result.filename || 'gifslab.gif';
      document.body.appendChild(a);
      a.click();
      setTimeout(() => a.remove(), 1000);
    },

    shareResult() {
      if (!this.result) return;
      if (window.App?.tryShare) {
        if (!App.tryShare(this.result.blob, this.result.filename)) {
          if (window.App?.toast) App.toast('Share not supported. Use Download.', 'error');
        }
        return;
      }
      try {
        const file = new File([this.result.blob], this.result.filename, { type: 'image/gif' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          navigator.share({ files: [file], title: this.result.filename }).catch(() => {});
        } else if (window.App?.toast) App.toast('Share not supported here.', 'error');
      } catch (e) {}
    },

    cleanupMedia() {
      this.stopPlayback();
      if (this.trimTimeline) {
        this.trimTimeline.destroy();
        this.trimTimeline = null;
}
      if (this._objectUrl) {
        try { URL.revokeObjectURL(this._objectUrl); } catch (e) {}
        this._objectUrl = null;
      }
      if (this._resultUrl) {
        try { URL.revokeObjectURL(this._resultUrl); } catch (e) {}
        this._resultUrl = null;
      }
      if (this.els.video) {
        try {
          this.els.video.pause();
          this.els.video.removeAttribute('src');
          this.els.video.load();
        } catch (e) {}
      }
      this.decodedFrames = null;
      this._reversePreviewCache = null;
      this.processing = false;
      clearTimeout(this._estTimer);
      this.media = null;
      this._estimate = null;
      if (this.interactiveLayer) this.interactiveLayer.innerHTML = '';
    }
  };

  root.GifsLabWorkspace = Workspace;
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => Workspace.init());
  } else {
    setTimeout(() => Workspace.init(), 0);
  }
})(window);
