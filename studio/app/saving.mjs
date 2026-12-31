import { capabilities, dimensions, movie, durationOf } from '../../engine/media/movie.mjs';
import { wav } from '../../engine/media/wav.mjs';
import { exportModel } from '../../engine/media/portable.mjs';
import { buildTake, samplePerformance } from '../../engine/media/session.mjs';
import { gestures } from '../../engine/motion/motion.mjs';
const $ = (id) => document.getElementById(id);
export function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 45000);
}
export function saveSheet(session, stage, current, notify, name) {
  const modal = $('saveDialog'),
    start = $('saveBtn'),
    cancel = $('cancelSave');
  const readout = $('formatReadout'),
    note = $('exportNote'),
    size = $('outRatio'),
    sequence = $('sequence');
  const quality = $('quality'),
    trans = $('cutout');
  let kind = 'movie',
    ticket = 0,
    controller = null,
    output = null,
    lastPose = null;
  function progress(p) {
    $('bar').value = p;
    $('percent').textContent = Math.floor(p * 100) + '%';
  }
  function lock(b) {
    for (const o of modal.querySelectorAll('button,select,input')) o.disabled = b && o !== cancel;
    cancel.hidden = !b;
    start.hidden = b;
    modal.querySelector('.saveProgress').hidden = !b;
    if (b) progress(0);
  }
  function option(key, show) {
    $(key).hidden = !show;
  }
  async function configure() {
    if (controller) return;
    const count = ++ticket;
    for (const o of modal.querySelectorAll('[data-format]'))
      o.setAttribute('aria-pressed', o.dataset.format === kind);
    const moving = kind === 'movie',
      image = kind === 'png',
      audio = kind === 'wav';
    option('mediaOptions', moving || image);
    option('transparentOption', image);
    option('motionOption', moving);
    const fine = quality.value === 'fine';
    const { width, height, frameRate } = dimensions(size.value, fine, $('scene').width / $('scene').height);
    const type = sequence.value;
    const speech = type === 'speech';
    const duration = durationOf(type, session.audio.duration, session.selected);
    const alpha = session.background === 'transparent' || (image && trans.checked);
    output = { width, height, frameRate, type, duration, alpha };
    start.disabled = false;
    note.textContent = '';
    readout.textContent = width + ' × ' + height;
    if (moving) {
      start.disabled = true;
      note.textContent = '正在检查浏览器编码能力…';
      const format = await capabilities({
        ...output,
        channels: speech ? session.audio.buffer.numberOfChannels : 0,
      });
      if (count !== ticket) return;
      start.disabled = !format;
      if (!format) {
        note.textContent = '当前浏览器不支持这个视频规格。请换用高清、纯色背景或桌面版 Chrome。';
        return;
      }
      output.format = format;
      readout.textContent +=
        ' · ' +
        frameRate +
        ' fps · ' +
        duration.toFixed(2) +
        ' 秒 · ' +
        format.toUpperCase() +
        (alpha ? ' 透明背景' : '');
      note.textContent = speech
        ? '按时间线渲染，保留原声和已加入的动作。导出时请保持页面打开。'
        : type === 'spin'
          ? '以当前姿势和机位绕角色旋转一周。'
          : '单独展示「' + gestures[session.selected || 'hand'][0] + '」动作。';
    } else if (image) {
      readout.textContent += ' · PNG' + (alpha ? ' · 透明底' : '');
      note.textContent = '按所选画幅保存当前表情和姿势，画面不包含操作面板。';
    } else if (audio) note.textContent = '保存当前口播的 WAV 文件。采样率为 48 kHz。';
    else {
      note.textContent =
        'GLB 导出当前这一套的模型、骨架、表情和常用动作。换装和场景请存成视频或项目。' +
        (session.audio.duration <= 120
          ? '另附当前口播的动作轨道，声音可单独导出。'
          : '长于 2 分钟的音频仅导出通用动作。');
    }
  }
  function show() {
    lastPose = current();
    size.value = session.ratio === 'auto' ? 'wide' : session.ratio;
    trans.checked = session.background === 'transparent';
    modal.showModal();
    configure();
  }
  async function run() {
    if (controller || start.disabled) return;
    controller = new AbortController();
    const { signal } = controller;
    lock(true);
    note.textContent = '正在生成文件…';
    await new Promise((r) => setTimeout(r, 25));
    try {
      const take = buildTake(session);
      let data, file;
      if (kind === 'movie' || kind === 'png') {
        const { width, height, type, alpha } = output,
          view = { ...session.view },
          action = session.selected || 'hand';
        const id = session.background,
          photo = session.images[id];
        if (kind === 'png') {
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          stage.paint(canvas, lastPose, view, id, photo, { clear: alpha });
          data = await new Promise((r) => canvas.toBlob(r, 'image/png'));
          file = name + '.png';
        } else {
          data = await movie({
            ...output,
            buffer: type === 'speech' ? session.audio.buffer : null,
            signal,
            progress,
            render(canvas, t) {
              let v = view,
                p;
              if (type === 'spin') {
                p = lastPose;
                v = { ...view, yaw: view.yaw + (t * 360) / output.duration };
              } else if (type === 'gesture')
                p = {
                  ...samplePerformance(session, 0, { quiet: true, gesture: action, at: t }),
                  outfit: lastPose.outfit,
                };
              else p = take.sample(t);
              stage.paint(canvas, p, v, id, photo, { clear: alpha });
            },
          });
          file = name + '-' + (type === 'gesture' ? action : type) + '.' + output.format;
        }
      } else if (kind === 'glb') {
        progress(0.1);
        data = await exportModel(stage.studio, { look: lastPose.outfit, view: session.view, take: take.duration <= 120 ? take : null, name });
        file = name + '.glb';
      } else {
        data = wav(session.audio.buffer);
        file = name + '.wav';
      }
      signal.throwIfAborted();
      if (!data?.size) throw new Error('文件为空，请降低分辨率重试。');
      progress(1);
      download(data, file);
      modal.close();
      notify('已生成 ' + file);
    } catch (error) {
      if (!signal.aborted) console.error(error);
      note.textContent = signal.aborted
        ? '已取消。'
        : '导出失败。' + (error.message || '请切换到桌面版 Chrome 后重试。');
    } finally {
      controller = null;
      lock(false);
    }
  }
  start.onclick = run;
  cancel.onclick = () => controller?.abort();
  modal.oncancel = (e) => {
    if (controller) {
      e.preventDefault();
      controller.abort();
    }
  };
  for (const button of modal.querySelectorAll('[data-format]'))
    button.onclick = () => {
      kind = button.dataset.format;
      configure();
    };
  for (const input of [size, quality, trans, sequence]) input.onchange = configure;
  return {
    show,
    get busy() {
      return !!controller;
    },
  };
}
