// Thin wrappers over the app-local native plugins. On the web every one of these
// is a no-op, so callers never branch on the platform themselves.

import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { parseHingeState, type HingeState } from './hinge';

export const isNative = Capacitor.isNativePlatform();

interface HingeBridge {
	getState(): Promise<{ state: string }>;
	addListener(event: 'change', cb: (e: { state: string }) => void): Promise<PluginListenerHandle>;
}
const Hinge = registerPlugin<HingeBridge>('Hinge');

/** Follow the iPhone Duo's hinge. Devices without a hinge only ever report 'none';
 *  on the web this never calls back at all. */
export async function watchHinge(onChange: (state: HingeState) => void): Promise<void> {
	if (!isNative) return;
	try {
		// Subscribe first, then read the current state — and drop that read if a
		// change event already landed while it was in flight, or a stale state could
		// overwrite a newer one mid-fold.
		let events = 0;
		await Hinge.addListener('change', (e) => {
			events++;
			onChange(parseHingeState(e.state));
		});
		const before = events;
		const { state } = await Hinge.getState();
		if (events === before) onChange(parseHingeState(state));
	} catch {
		/* native shell without the plugin: width-only layout, as before */
	}
}

interface LabelScanBridge {
	recognize(options: { image: string }): Promise<{ lines: string[] }>;
}
const LabelScan = registerPlugin<LabelScanBridge>('LabelScan');

function toDataUrl(blob: Blob): Promise<string> {
	return new Promise((resolve, reject) => {
		const reader = new FileReader();
		reader.onload = () => resolve(reader.result as string);
		reader.onerror = () => reject(reader.error);
		reader.readAsDataURL(blob);
	});
}

// Reading takes about a second. A call that has not answered by now never will,
// and the form must not sit on "Reading the label…" for ever.
const READ_TIMEOUT_MS = 20_000;

/** The text printed on a photographed tin, one line per item — read on the
 *  device by LabelScanPlugin.swift, never sent anywhere. `null` means there is
 *  no recogniser HERE (the web). On the phone the answer is always a list: a
 *  photo with no text, a failed read and a timeout are all "nothing was read",
 *  which is what the person holding the tin needs to be told. What the lines
 *  mean is $lib/catalog/label-match.ts's business. */
export async function recognizeLabel(photo: Blob): Promise<string[] | null> {
	if (!isNative) return null;
	try {
		const image = await toDataUrl(photo);
		const { lines } = await Promise.race([
			LabelScan.recognize({ image }),
			new Promise<never>((_, reject) =>
				setTimeout(() => reject(new Error('label read timed out')), READ_TIMEOUT_MS)
			)
		]);
		return Array.isArray(lines) ? lines.filter((l) => typeof l === 'string') : [];
	} catch {
		return [];
	}
}
