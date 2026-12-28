import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import type { MeetingStart } from '../context/AppContext';
import { MeetingStartScreen } from './MeetingStartScreen';

const GUEST_LOCATIONS_KEY = 'tennis-mate-guest-locations';
const MAX_RECENT_LOCATIONS = 10;

const readPlaces = (): string[] => {
    try {
        const saved = JSON.parse(localStorage.getItem(GUEST_LOCATIONS_KEY) || '[]');
        return Array.isArray(saved) ? saved : [];
    } catch {
        return [];
    }
};

export const GuestSessionManager: React.FC<{ onSessionReady: () => void }> = ({ onSessionReady }) => {
    const { players, matches, sessionLocation, sessionDate, startGuestSession } = useApp();
    const [places] = useState(readPlaces);
    const waiting = matches.filter(m => !m.isFinished).length;

    const handleStart = (start: MeetingStart) => {
        startGuestSession(start);
        if (start.location) {
            const next = [start.location, ...places.filter(p => p !== start.location)].slice(0, MAX_RECENT_LOCATIONS);
            localStorage.setItem(GUEST_LOCATIONS_KEY, JSON.stringify(next));
        }
        onSessionReady();
    };

    return (
        <MeetingStartScreen
            title="이 폰에 저장"
            desc="기록은 이 브라우저에만 남습니다. 브라우저 데이터를 지우면 함께 사라지니, 가끔 기록 탭에서 백업해 두세요."
            current={matches.length > 0 ? {
                finished: matches.length - waiting, waiting, date: sessionDate, location: sessionLocation, onResume: onSessionReady
            } : undefined}
            rosterCount={players.filter(p => p.active).length}
            places={places}
            confirmStart={waiting > 0 ? `남은 경기 ${waiting}건은 지워지고, 끝난 경기는 지난 기록에 남습니다. 새 모임을 시작할까요?` : null}
            onStart={handleStart}
        />
    );
};
