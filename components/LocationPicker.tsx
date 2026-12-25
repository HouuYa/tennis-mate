import React, { useState, useEffect } from 'react';
import { MapPin, Locate, Loader2 } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import { API_ENDPOINTS } from '../constants';
import { supabase } from '../services/supabaseClient';

interface LocationPickerProps {
    value: string;
    onChange: (value: string) => void;
    className?: string;
    loadHistory?: boolean; // Whether to load recent locations from Supabase (Cloud mode only)
    suggestions?: string[]; // External suggestions (e.g. from Google Sheets)
}

export const LocationPicker: React.FC<LocationPickerProps> = ({
    value,
    onChange,
    className = "",
    loadHistory = false,
    suggestions = []
}) => {
    const { showToast } = useToast();
    const [gettingLocation, setGettingLocation] = useState(false);
    const [previousLocations, setPreviousLocations] = useState<string[]>([]);

    // Combine fetched history and external suggestions
    const allSuggestions = Array.from(new Set([...previousLocations, ...suggestions])).slice(0, 50);

    useEffect(() => {
        if (loadHistory) {
            fetchPreviousLocations();
        }
    }, [loadHistory]);

    const fetchPreviousLocations = async () => {
        // Only attempt if supabase is configured
        try {
            const { data, error } = await supabase
                .from('sessions')
                .select('location')
                .not('location', 'is', null)
                .order('played_at', { ascending: false })
                .limit(100);

            if (!error && data) {
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                const locations = (data as any[])
                    .map(s => s.location)
                    .filter((loc): loc is string => loc !== null);
                const uniqueLocations = Array.from(new Set(locations));
                setPreviousLocations(uniqueLocations);
            }
        } catch (e) {
            // Supabase might not be setup or relevant in local mode, ignore
        }
    };

    const handleGetLocation = () => {
        if (!navigator.geolocation) {
            showToast('이 브라우저에서 위치 서비스를 사용할 수 없습니다. 직접 입력해 주세요.', 'warning');
            return;
        }

        // Check if site is accessed via HTTPS (required for iOS Safari)
        if (window.location.protocol !== 'https:' && window.location.hostname !== 'localhost') {
            showToast('위치 서비스는 HTTPS에서만 사용 가능합니다. 직접 입력해 주세요.', 'warning');
            return;
        }

        setGettingLocation(true);
        navigator.geolocation.getCurrentPosition(
            async (position) => {
                try {
                    const { latitude, longitude } = position.coords;
                    const response = await fetch(
                        `${API_ENDPOINTS.NOMINATIM_REVERSE}?format=json&lat=${latitude}&lon=${longitude}`
                    );
                    const data = await response.json();

                    let displayAddress = data.display_name;
                    // Prioritize specific address parts for shorter display
                    if (data.address) {
                        const { road, suburb, city, town, village } = data.address;
                        const area = suburb || village || town || city;
                        if (road && area) {
                            displayAddress = `${road}, ${area}`;
                        }
                    }

                    const detectedLocation = displayAddress || `${latitude.toFixed(4)}, ${longitude.toFixed(4)}`;
                    onChange(detectedLocation);
                    showToast('현재 위치를 입력했습니다.', 'success');
                } catch (error) {
                    // Fallback to coordinates
                    const { latitude, longitude } = position.coords;
                    onChange(`${latitude.toFixed(4)}, ${longitude.toFixed(4)}`);
                    showToast('주소를 찾지 못해 좌표로 입력했습니다.', 'success');
                }
                setGettingLocation(false);
            },
            (error) => {
                let errorMessage = '위치를 가져올 수 없습니다';
                let toastType: 'error' | 'warning' = 'warning';
                switch (error.code) {
                    case error.PERMISSION_DENIED:
                        errorMessage = '위치 접근이 거부되었습니다. 브라우저 설정에서 위치 권한을 허용해 주세요.';
                        toastType = 'warning';
                        break;
                    case error.POSITION_UNAVAILABLE:
                        errorMessage = '위치를 확인할 수 없습니다. 다시 시도하거나 직접 입력해 주세요.';
                        break;
                    case error.TIMEOUT:
                        errorMessage = '위치 요청 시간이 초과되었습니다. 다시 시도하거나 직접 입력해 주세요.';
                        break;
                }
                showToast(errorMessage, toastType);
                setGettingLocation(false);
            },
            {
                enableHighAccuracy: false, // Better for mobile/speed
                timeout: 10000, // 10s timeout
                maximumAge: 60000 // Accept cached position up to 1 min old
            }
        );
    };

    return (
        <div className={`space-y-2 ${className}`}>
            <span className="block text-sm font-bold text-ink-soft">장소</span>
            <div className="flex items-center gap-2 bg-surface px-3 rounded-lg border border-line focus-within:border-court transition-colors">
                <MapPin size={16} className="text-court" />
                <input
                    type="text"
                    value={value}
                    onChange={(e) => onChange(e.target.value)}
                    placeholder="예: 올림픽공원"
                    aria-label="장소"
                    className="bg-transparent py-3 text-ink placeholder-ink-mute text-base w-full min-w-0 outline-none"
                />
                <button
                    type="button"
                    onClick={handleGetLocation}
                    disabled={gettingLocation}
                    className="w-11 h-11 -mr-2 my-0.5 shrink-0 flex items-center justify-center rounded-lg bg-sunken hover:bg-line transition-colors disabled:opacity-50"
                    title="현재 위치 사용"
                    aria-label="현재 위치 사용"
                >
                    {gettingLocation ? <Loader2 size={16} className="animate-spin text-court" /> : <Locate size={16} className="text-court" />}
                </button>
            </div>

            {allSuggestions.length > 0 && (
                <div className="mt-2">
                    <select
                        onChange={(e) => {
                            if (e.target.value) {
                                onChange(e.target.value);
                            }
                        }}
                        value={allSuggestions.includes(value) ? value : ""}
                        aria-label="이전 장소에서 선택"
                        className="w-full bg-surface text-ink-soft h-11 px-3 text-base rounded-lg border border-line outline-none focus:border-court transition-colors"
                    >
                        <option value="" disabled>이전 장소에서 선택</option>
                        {allSuggestions.map((loc, idx) => (
                            <option key={idx} value={loc}>
                                {loc === 'Unknown Location' ? '장소 미정' : loc}
                            </option>
                        ))}
                    </select>
                </div>
            )}
        </div>
    );
};
