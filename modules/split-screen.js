// =============================================================================
// NORA BROWSER — SPLIT SCREEN MANAGER
// modules/split-screen.js — Plan C Dual-View Split Screen Engine
// =============================================================================

class SplitScreenManager {
    constructor() {
        this.enabled = false;
        this.primaryTabId = null;
        this.secondaryTabId = null;
        this.orientation = 'horizontal'; // 'horizontal' (left/right) or 'vertical' (top/bottom)
        this.ratio = 50; // Percent for primary panel (20 to 80)
    }

    // Enable Split Screen with two real tabs
    enable(primaryTabId, secondaryTabId, orientation = 'horizontal', ratio = 50) {
        if (!primaryTabId || !secondaryTabId) {
            throw new Error("Both primary and secondary tab IDs are required for split screen.");
        }
        if (primaryTabId === secondaryTabId) {
            throw new Error("Cannot split-screen the same tab on both sides.");
        }

        this.primaryTabId = primaryTabId;
        this.secondaryTabId = secondaryTabId;
        this.orientation = orientation === 'vertical' ? 'vertical' : 'horizontal';
        this.setRatio(ratio);
        this.enabled = true;

        return this.getState();
    }

    // Disable Split Screen
    disable() {
        this.enabled = false;
        const previousSecondary = this.secondaryTabId;
        this.secondaryTabId = null;
        return { enabled: false, closedTabId: previousSecondary };
    }

    // Set split ratio (20% to 80%)
    setRatio(ratio) {
        const val = Number(ratio);
        if (!Number.isFinite(val)) {
            throw new Error("Invalid split ratio.");
        }
        this.ratio = Math.max(20, Math.min(80, Math.round(val)));
        return this.ratio;
    }

    // Set orientation ('horizontal' or 'vertical')
    setOrientation(orientation) {
        this.orientation = orientation === 'vertical' ? 'vertical' : 'horizontal';
        return this.orientation;
    }

    // Swap panels
    swapPanels() {
        if (!this.enabled) return false;
        const temp = this.primaryTabId;
        this.primaryTabId = this.secondaryTabId;
        this.secondaryTabId = temp;
        return this.getState();
    }

    // Calculate bounds for both views given the container bounding box
    calculateBounds(containerBounds) {
        if (!this.enabled || !containerBounds) return null;

        const { x = 0, y = 0, width = 1200, height = 600 } = containerBounds;
        const dividerThickness = 4; // Visual separation

        if (this.orientation === 'horizontal') {
            // Side-by-side (left / right)
            const primaryWidth = Math.round((width - dividerThickness) * (this.ratio / 100));
            const secondaryWidth = Math.max(0, width - dividerThickness - primaryWidth);

            return {
                primary: {
                    x: Math.round(x),
                    y: Math.round(y),
                    width: primaryWidth,
                    height: Math.round(height)
                },
                secondary: {
                    x: Math.round(x + primaryWidth + dividerThickness),
                    y: Math.round(y),
                    width: secondaryWidth,
                    height: Math.round(height)
                },
                orientation: 'horizontal',
                dividerX: Math.round(x + primaryWidth)
            };
        } else {
            // Top / bottom stacked
            const primaryHeight = Math.round((height - dividerThickness) * (this.ratio / 100));
            const secondaryHeight = Math.max(0, height - dividerThickness - primaryHeight);

            return {
                primary: {
                    x: Math.round(x),
                    y: Math.round(y),
                    width: Math.round(width),
                    height: primaryHeight
                },
                secondary: {
                    x: Math.round(x),
                    y: Math.round(y + primaryHeight + dividerThickness),
                    width: Math.round(width),
                    height: secondaryHeight
                },
                orientation: 'vertical',
                dividerY: Math.round(y + primaryHeight)
            };
        }
    }

    isEnabled() {
        return this.enabled;
    }

    getPrimaryTabId() {
        return this.primaryTabId;
    }

    getSecondaryTabId() {
        return this.secondaryTabId;
    }

    getRatio() {
        return this.ratio;
    }

    getOrientation() {
        return this.orientation;
    }

    getState() {
        return {
            enabled: this.enabled,
            primaryTabId: this.primaryTabId,
            secondaryTabId: this.secondaryTabId,
            orientation: this.orientation,
            ratio: this.ratio
        };
    }
}

module.exports = SplitScreenManager;
