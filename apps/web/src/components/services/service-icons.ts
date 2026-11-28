import type { LucideIcon } from 'lucide-react';
import {
    Activity,
    Baby,
    Bone,
    Brain,
    Eye,
    HeartPulse,
    ShieldCheck,
    Syringe,
} from 'lucide-react';

/** Icon + colours per service `iconKey`; shared by the services list and the service detail page. */
export type IconConfig = {
    Icon: LucideIcon;
    iconClassName: string;
    backgroundClassName: string;
};

export const ICON_MAP: Record<string, IconConfig> = {
    heartPulse: {
        Icon: HeartPulse,
        iconClassName: 'text-brand-orange',
        backgroundClassName: 'bg-brand-orange/10',
    },
    brain: {
        Icon: Brain,
        iconClassName: 'text-brand-blue',
        backgroundClassName: 'bg-brand-blue-soft',
    },
    shieldCheck: {
        Icon: ShieldCheck,
        iconClassName: 'text-brand-orange',
        backgroundClassName: 'bg-brand-orange/10',
    },
    activity: {
        Icon: Activity,
        iconClassName: 'text-brand-blue',
        backgroundClassName: 'bg-brand-blue-soft',
    },
    baby: {
        Icon: Baby,
        iconClassName: 'text-brand-orange',
        backgroundClassName: 'bg-brand-orange/10',
    },
    eye: {
        Icon: Eye,
        iconClassName: 'text-brand-blue',
        backgroundClassName: 'bg-brand-blue-soft',
    },
    syringe: {
        Icon: Syringe,
        iconClassName: 'text-brand-orange',
        backgroundClassName: 'bg-brand-orange/10',
    },
    bone: {
        Icon: Bone,
        iconClassName: 'text-brand-blue',
        backgroundClassName: 'bg-brand-blue-soft',
    },
};

export const FALLBACK_ICON: IconConfig = {
    Icon: Activity,
    iconClassName: 'text-brand-blue',
    backgroundClassName: 'bg-brand-blue-soft',
};

export function getServiceIcon(iconKey: string | null | undefined): IconConfig {
    return iconKey ? ICON_MAP[iconKey] ?? FALLBACK_ICON : FALLBACK_ICON;
}
