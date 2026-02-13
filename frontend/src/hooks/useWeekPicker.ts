/**
 * Week Picker Hook
 */

import { useState, useCallback, useMemo } from 'react';
import { getWeekStart, toApiDate, getWeekDates } from '../utils/format';

export function useWeekPicker(initialWeek?: Date) {
  const [currentWeek, setCurrentWeek] = useState<Date>(() => initialWeek || getWeekStart());

  const weekDates = useMemo(() => getWeekDates(currentWeek), [currentWeek]);
  const weekStartString = useMemo(() => toApiDate(currentWeek), [currentWeek]);

  const goToPreviousWeek = useCallback(() => {
    const newWeek = new Date(currentWeek);
    newWeek.setDate(newWeek.getDate() - 7);
    setCurrentWeek(newWeek);
  }, [currentWeek]);

  const goToNextWeek = useCallback(() => {
    const newWeek = new Date(currentWeek);
    newWeek.setDate(newWeek.getDate() + 7);
    setCurrentWeek(newWeek);
  }, [currentWeek]);

  const goToToday = useCallback(() => {
    setCurrentWeek(getWeekStart());
  }, []);

  const isCurrentWeek = useMemo(() => {
    const todayWeek = getWeekStart();
    return toApiDate(currentWeek) === toApiDate(todayWeek);
  }, [currentWeek]);

  return {
    currentWeek,
    weekDates,
    weekStartString,
    goToPreviousWeek,
    goToNextWeek,
    goToToday,
    isCurrentWeek
  };
}
