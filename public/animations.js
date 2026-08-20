// animations.js - Animation effects for Quiztimer4Zoom

const Animations = {
	// Helper function to convert hex color to rgba with transparency
	hexToRgba(hex, alpha) {
		const r = parseInt(hex.slice(1, 3), 16);
		const g = parseInt(hex.slice(3, 5), 16);
		const b = parseInt(hex.slice(5, 7), 16);
		return `rgba(${r}, ${g}, ${b}, ${alpha})`;
	},

	// Draw a single frame with custom colors
	async drawFrame(canvas, ctx, time, bgColor, fgColor, options) {
		const { backgroundTransparency, numberTransparency, posX, posY, secondDigitOffset18, x, y, zoomSdk, zIndex } = options;

		const bgAlpha = (100 - backgroundTransparency) / 100;
		const fgAlpha = (100 - numberTransparency) / 100;
		const bgColorWithAlpha = this.hexToRgba(bgColor, bgAlpha);
		const fgColorWithAlpha = this.hexToRgba(fgColor, fgAlpha);

		// Clear canvas
		ctx.clearRect(0, 0, canvas.width, canvas.height);

		// Draw background
		ctx.fillStyle = bgColorWithAlpha;
		ctx.fillRect(0, 0, canvas.width, canvas.height);

		// Draw text
		ctx.fillStyle = fgColorWithAlpha;
		if (time >= 10 && time <= 19) {
			const str = String(time);
			ctx.fillText(str[0], posX, posY);
			ctx.fillText(str[1], posX + secondDigitOffset18, posY);
		} else {
			ctx.fillText(time, posX, posY);
		}

		// Get image data and send to SDK
		const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);

		const drawResult = await zoomSdk.drawImage({
			imageData,
			zIndex,
			x,
			y,
		});

		return drawResult.imageId;
	},

	// Draw a frame with scale transform. bgColor/fgColor are resolved once by
	// the caller before the frame loop, since color state is invariant across
	// all frames of a single transition.
	async drawFrameWithScale(canvas, ctx, time, scale, bgColor, fgColor, options) {
		const { backgroundTransparency, numberTransparency, posX, posY, secondDigitOffset18, x, y, zoomSdk, zIndex } = options;

		const bgAlpha = (100 - backgroundTransparency) / 100;
		const fgAlpha = (100 - numberTransparency) / 100;
		const bgColorWithAlpha = this.hexToRgba(bgColor, bgAlpha);
		const fgColorWithAlpha = this.hexToRgba(fgColor, fgAlpha);

		// Clear canvas
		ctx.clearRect(0, 0, canvas.width, canvas.height);

		// Save context state
		ctx.save();

		// Apply scale transform from center
		const centerX = canvas.width / 2;
		const centerY = canvas.height / 2;
		ctx.translate(centerX, centerY);
		ctx.scale(scale, scale);
		ctx.translate(-centerX, -centerY);

		// Draw background
		ctx.fillStyle = bgColorWithAlpha;
		ctx.fillRect(0, 0, canvas.width, canvas.height);

		// Draw text
		ctx.fillStyle = fgColorWithAlpha;
		if (time >= 10 && time <= 19) {
			const str = String(time);
			ctx.fillText(str[0], posX, posY);
			ctx.fillText(str[1], posX + secondDigitOffset18, posY);
		} else {
			ctx.fillText(time, posX, posY);
		}

		// Restore context
		ctx.restore();

		// Get image data and send to SDK
		const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);

		const drawResult = await zoomSdk.drawImage({
			imageData,
			zIndex,
			x,
			y,
		});

		return drawResult.imageId;
	},

	// Draw a frame with independent X/Y scale transform, for squash/stretch
	// effects. bgColor/fgColor are resolved once by the caller before the
	// frame loop, since color state is invariant across all frames of a
	// single transition.
	async drawFrameWithSquash(canvas, ctx, time, scaleX, scaleY, bgColor, fgColor, options) {
		const { backgroundTransparency, numberTransparency, posX, posY, secondDigitOffset18, x, y, zoomSdk, zIndex } = options;

		const bgAlpha = (100 - backgroundTransparency) / 100;
		const fgAlpha = (100 - numberTransparency) / 100;
		const bgColorWithAlpha = this.hexToRgba(bgColor, bgAlpha);
		const fgColorWithAlpha = this.hexToRgba(fgColor, fgAlpha);

		// Clear canvas
		ctx.clearRect(0, 0, canvas.width, canvas.height);

		// Draw background at full, unscaled size — only the number bounces
		ctx.fillStyle = bgColorWithAlpha;
		ctx.fillRect(0, 0, canvas.width, canvas.height);

		// Save context state
		ctx.save();

		// Apply squash/stretch transform centered on the digit's own anchor
		// point, not the canvas center, so it bounces in place rather than
		// drifting toward the canvas middle as it scales.
		ctx.translate(posX, posY);
		ctx.scale(scaleX, scaleY);
		ctx.translate(-posX, -posY);

		// Draw text
		ctx.fillStyle = fgColorWithAlpha;
		if (time >= 10 && time <= 19) {
			const str = String(time);
			ctx.fillText(str[0], posX, posY);
			ctx.fillText(str[1], posX + secondDigitOffset18, posY);
		} else {
			ctx.fillText(time, posX, posY);
		}

		// Restore context
		ctx.restore();

		// Get image data and send to SDK
		const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);

		const drawResult = await zoomSdk.drawImage({
			imageData,
			zIndex,
			x,
			y,
		});

		return drawResult.imageId;
	},

	// Bounce/squash animation on number change (4 frames): squashes wide and
	// short, then stretches tall and narrow past 100%, then settles back —
	// a springier alternative to the uniform-scale pulse. Settles fully back
	// to 1.0/1.0 within its own short, fixed-timing window for the same
	// reason pulseTransition does (see its comment below): each frame is a
	// real Zoom SDK round-trip with variable latency, so relying on the next
	// second's tick to reset the shape would land at an unpredictable moment.
	async bounceTransition(canvas, ctx, time, options) {
		const frames = 4;
		const frameDelay = 30;
		const scalesX = [0.85, 1.12, 0.97, 1.0];
		const scalesY = [1.2, 0.9, 1.02, 1.0];

		const colors = options.getColorsForState(options.getColorState(time));
		const fgColor = colors.number;
		const bgColor = colors.background;

		for (let i = 0; i < frames; i++) {
			const newImageId = await this.drawFrameWithSquash(canvas, ctx, time, scalesX[i], scalesY[i], bgColor, fgColor, options);

			// Clear the previous frame now that the new one has drawn — Zoom's
			// overlay stacks images rather than replacing them in place, so
			// every intermediate frame needs its own clear.
			if (options.prevImageId !== '0') {
				options.zoomSdk.clearImage({ imageId: options.prevImageId });
			}
			options.prevImageId = newImageId;

			// Wait before next frame (except on last frame)
			if (i < frames - 1) {
				await new Promise(resolve => setTimeout(resolve, frameDelay));
			}
		}

		// Update cache tracking
		options.lastDrawnTime = time;
		options.lastColorState = options.getColorState(time);
	},

	// Pulse animation on number change (3 frames: 100% -> 110% -> 100%).
	// Trimming the settle-back frame (to save one SDK round-trip) left the
	// number stuck enlarged until the next second's tick reset it — and since
	// each tick's draw is itself a real Zoom SDK round-trip with variable
	// latency, that reset landed at an unpredictable moment, reading as an
	// irregular jump rather than a pulse. Settling back to 100% inside this
	// animation's own short, fixed-timing window fixes that.
	async pulseTransition(canvas, ctx, time, options) {
		const frames = 3;
		const frameDelay = 33;
		const scales = [1.0, 1.1, 1.0];

		const colors = options.getColorsForState(options.getColorState(time));
		const fgColor = colors.number;
		const bgColor = colors.background;

		for (let i = 0; i < frames; i++) {
			const currentScale = scales[i];

			const newImageId = await this.drawFrameWithScale(canvas, ctx, time, currentScale, bgColor, fgColor, options);

			// Clear the previous frame now that the new one has drawn — Zoom's
			// overlay stacks images rather than replacing them in place, so
			// every intermediate frame needs its own clear.
			if (options.prevImageId !== '0') {
				options.zoomSdk.clearImage({ imageId: options.prevImageId });
			}
			options.prevImageId = newImageId;

			// Wait before next frame (except on last frame)
			if (i < frames - 1) {
				await new Promise(resolve => setTimeout(resolve, frameDelay));
			}
		}

		// Update cache tracking
		options.lastDrawnTime = time;
		options.lastColorState = options.getColorState(time);
	},

	// Draw a frame with position offset for shake effect. bgColor/fgColor are
	// resolved once by the caller before the frame loop, since color state is
	// invariant across all frames of a single transition.
	async drawFrameWithOffset(canvas, ctx, time, offsetX, bgColor, fgColor, options) {
		const { backgroundTransparency, numberTransparency, posX, posY, x, y, zoomSdk, zIndex } = options;

		const bgAlpha = (100 - backgroundTransparency) / 100;
		const fgAlpha = (100 - numberTransparency) / 100;
		const bgColorWithAlpha = this.hexToRgba(bgColor, bgAlpha);
		const fgColorWithAlpha = this.hexToRgba(fgColor, fgAlpha);

		// Clear canvas
		ctx.clearRect(0, 0, canvas.width, canvas.height);

		// Draw background
		ctx.fillStyle = bgColorWithAlpha;
		ctx.fillRect(0, 0, canvas.width, canvas.height);

		// Draw text
		ctx.fillStyle = fgColorWithAlpha;
		ctx.fillText(time, posX, posY);

		// Get image data and send to SDK with offset X position
		const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);

		const drawResult = await zoomSdk.drawImage({
			imageData,
			zIndex,
			x: x + offsetX,
			y,
		});

		return drawResult.imageId;
	},

	// Shake animation when entering timeout (5 frames, ~150ms total)
	async shakeTransition(canvas, ctx, time, options) {
		const frames = 5;
		const frameDelay = 30; // 30ms per frame = ~150ms total
		const offsets = [0, -8, 8, -4, 0]; // Wobble left and right, then center

		const colors = options.getColorsForState(options.getColorState(time));
		const fgColor = colors.number;
		const bgColor = colors.background;

		for (let i = 0; i < frames; i++) {
			const currentOffset = offsets[i];

			const newImageId = await this.drawFrameWithOffset(canvas, ctx, time, currentOffset, bgColor, fgColor, options);

			// Clear the previous frame now that the new one has drawn — Zoom's
			// overlay stacks images rather than replacing them in place, so
			// every intermediate frame needs its own clear.
			if (options.prevImageId !== '0') {
				options.zoomSdk.clearImage({ imageId: options.prevImageId });
			}
			options.prevImageId = newImageId;

			// Wait before next frame (except on last frame)
			if (i < frames - 1) {
				await new Promise(resolve => setTimeout(resolve, frameDelay));
			}
		}

		// Update cache tracking
		options.lastDrawnTime = time;
		options.lastColorState = options.getColorState(time);
	},

	// Blinking animation when time reaches zero (loops until stopped)
	async blinkAtTimeout(canvas, ctx, time, options) {
		const { backgroundTransparency, numberTransparency, posX, posY, x, y, zoomSdk, zIndex, getColorsForState } = options;

		// Get timeout colors
		const timeoutColors = getColorsForState('timeout');
		const bgColor = timeoutColors.background;
		const fgColor = timeoutColors.number;

		// 7 frames (odd) so the animation starts AND ends on the selected
		// colors instead of finishing on the swapped state.
		const frames = 7; // 3 complete color swaps, settling back on the real colors
		const frameDelay = 200; // 200ms per frame = slower, more dramatic blink

		for (let i = 0; i < frames; i++) {
			const isEven = i % 2 === 0;
			const currentBgColor = isEven ? bgColor : fgColor;
			const currentFgColor = isEven ? fgColor : bgColor;

			const newImageId = await this.drawFrame(canvas, ctx, time, currentBgColor, currentFgColor, options);

			// Clear the previous frame now that the new one has drawn — Zoom's
			// overlay stacks images rather than replacing them in place, so
			// every intermediate frame needs its own clear.
			if (options.prevImageId !== '0') {
				zoomSdk.clearImage({ imageId: options.prevImageId });
			}
			options.prevImageId = newImageId;

			// Wait before next frame
			if (i < frames - 1) {
				await new Promise(resolve => setTimeout(resolve, frameDelay));
			}
		}

		// Update cache tracking
		options.lastDrawnTime = time;
		options.lastColorState = 'timeout';
	}
};

// Dual-mode export. The browser loads this as a classic <script>, so `Animations`
// must exist as a global; the test suite imports it as a module. A bare `export`
// cannot be used here — it is a syntax error in a classic script.
if (typeof globalThis !== 'undefined') {
	globalThis.Animations = Animations;
}
if (typeof module !== 'undefined' && module.exports) {
	module.exports = { Animations };
}
