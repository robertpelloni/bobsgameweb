/**
 * ScreenRecorder — game-side screen recording (E3).
 *
 * Captures the game's own canvas with captureStream() + MediaRecorder and
 * hands back a downloadable .webm. No getDisplayMedia (that would record
 * the whole desktop and needs a picker); this records exactly the game
 * surface, which is what "record the cutscene test play" means here.
 *
 * Support is detected, never assumed: start() throws a plain-language
 * error when the browser has no MediaRecorder/captureStream, and the UI
 * surfaces that instead of pretending to record.
 */

export const RECORDER_MIME_CANDIDATES = [
	"video/webm;codecs=vp9,opus",
	"video/webm;codecs=vp8,opus",
	"video/webm",
	"video/mp4",
] as const;

/** Pure: pick the first candidate the platform says it can record. */
export function pickRecorderMimeType(
	candidates: readonly string[],
	isTypeSupported: (mime: string) => boolean,
): string {
	for (const mime of candidates) {
		try {
			if (isTypeSupported(mime)) return mime;
		} catch {
			// a throwing isTypeSupported counts as "not supported"
		}
	}
	return "";
}

export function recorderSupported(): boolean {
	return (
		typeof MediaRecorder !== "undefined" &&
		typeof HTMLCanvasElement !== "undefined" &&
		typeof HTMLCanvasElement.prototype.captureStream === "function"
	);
}

export class ScreenRecorder {
	private recorder: MediaRecorder | null = null;
	private chunks: Blob[] = [];
	private stream: MediaStream | null = null;
	private startedAt = 0;
	private mimeType = "";

	get recording(): boolean {
		return this.recorder !== null && this.recorder.state === "recording";
	}

	get elapsedSeconds(): number {
		if (!this.recording) return 0;
		return (Date.now() - this.startedAt) / 1000;
	}

	start(canvas: HTMLCanvasElement, fps = 60): void {
		if (this.recording) return;
		if (!recorderSupported()) {
			throw new Error(
				"Screen recording is not supported in this browser (no MediaRecorder / canvas capture).",
			);
		}
		this.chunks = [];
		this.mimeType = pickRecorderMimeType(RECORDER_MIME_CANDIDATES, (m) =>
			MediaRecorder.isTypeSupported(m),
		);
		this.stream = canvas.captureStream(fps);
		this.recorder = new MediaRecorder(
			this.stream,
			this.mimeType ? { mimeType: this.mimeType, videoBitsPerSecond: 8_000_000 } : undefined,
		);
		this.recorder.ondataavailable = (e) => {
			if (e.data && e.data.size > 0) this.chunks.push(e.data);
		};
		this.recorder.start(250);
		this.startedAt = Date.now();
	}

	/** Stop and resolve with the recorded video blob. */
	stop(): Promise<Blob> {
		return new Promise((resolve, reject) => {
			if (!this.recorder) {
				reject(new Error("Recorder was not running."));
				return;
			}
			const rec = this.recorder;
			rec.onstop = () => {
				const type = this.mimeType || "video/webm";
				const blob = new Blob(this.chunks, { type });
				this.recorder = null;
				this.chunks = [];
				if (this.stream) {
					for (const t of this.stream.getTracks()) t.stop();
					this.stream = null;
				}
				resolve(blob);
			};
			rec.stop();
		});
	}
}

/** Trigger a browser download for a blob (the recording's delivery path). */
export function downloadBlob(blob: Blob, filename: string): void {
	const url = URL.createObjectURL(blob);
	const a = document.createElement("a");
	a.href = url;
	a.download = filename;
	document.body.appendChild(a);
	a.click();
	a.remove();
	setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export function recordingFilename(scriptName: string): string {
	const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
	const slug = scriptName.replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-") || "cutscene";
	return `${slug}-${stamp}.webm`;
}
