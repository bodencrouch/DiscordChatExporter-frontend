import type { Message } from "./interfaces";
import { snowflakeToDate } from "./time";

export function checkUrl(asset: unknown): string {
    if (!asset || typeof asset !== 'object' || !('path' in asset)) return '';
    const path = asset.path;
    if (typeof path !== 'string' || !path) return '';
    if (/^https?:\/\//i.test(path)) return path;
    return '/input/' + path.split('/').map(encodeURIComponent).join('/');
}


function fallbackCopyTextToClipboard(text) {
    var textArea = document.createElement("textarea");
    textArea.value = text;

    // Avoid scrolling to bottom
    textArea.style.top = "0";
    textArea.style.left = "0";
    textArea.style.position = "fixed";

    document.body.appendChild(textArea);
    textArea.focus();
    textArea.select();

    let successful = false;
    try {
        successful = document.execCommand('copy');
        var msg = successful ? 'successful' : 'unsuccessful';
        console.log('Fallback: Copying text command was ' + msg);
    } catch (err) {
        console.error('Fallback: Oops, unable to copy', err);
    }

    document.body.removeChild(textArea);
    return successful;
}
export async function copyTextToClipboard(text: string | bigint): Promise<boolean> {
    if (navigator.clipboard) {
        try {
            await navigator.clipboard.writeText(String(text))
            return true
        } catch {
            // The browser may still allow a user-initiated legacy copy.
        }
    }
    return fallbackCopyTextToClipboard(String(text))
}

export function humanFileSize(bytes: number, decimalPlaces: number) {
    if (bytes < 1024) {
        return `${bytes} B`;
    } else if (bytes < 1024 * 1024) {
        return `${Math.round(bytes / 1024 * Math.pow(10, decimalPlaces)) / Math.pow(10, decimalPlaces)} KB`;
    } else if (bytes < 1024 * 1024 * 1024) {
        return `${Math.round(bytes / 1024 / 1024 * Math.pow(10, decimalPlaces)) / Math.pow(10, decimalPlaces)} MB`;
    } else {
        return `${Math.round(bytes / 1024 / 1024 / 1024 * Math.pow(10, decimalPlaces)) / Math.pow(10, decimalPlaces)} GB`;
    }
}

export function isObjectEqual(a: any, b: any) {
	return JSON.stringify(a) === JSON.stringify(b)
}

export function isDateDifferent(previousMessage: Message | null, message: Message) {
    if (!previousMessage) {
        return true;
    }
    if (!message) {
        return true;
    }
    if (!previousMessage._id) {
        return true;
    }
    if (!message._id) {
        return true;
    }

    let prevDate = snowflakeToDate(previousMessage._id);
    let date = snowflakeToDate(message._id);

    return prevDate.getDate() !== date.getDate() || prevDate.getMonth() !== date.getMonth() || prevDate.getFullYear() !== date.getFullYear()
}