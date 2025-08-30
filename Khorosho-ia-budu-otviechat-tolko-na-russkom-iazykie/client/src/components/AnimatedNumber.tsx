import React, { useEffect, useState, useRef } from 'react';
import { cn } from '@/lib/utils';

interface AnimatedNumberProps {
  value: number | string;
  className?: string;
  children?: React.ReactNode;
  format?: (value: number) => string;
  duration?: number;
  enableAnimation?: boolean;
}

export const AnimatedNumber: React.FC<AnimatedNumberProps> = ({
  value,
  className = '',
  children,
  format,
  duration = 600,
  enableAnimation = true
}) => {
  const [prevValue, setPrevValue] = useState<number | string>(value);
  const [animationClass, setAnimationClass] = useState('');
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (!enableAnimation) {
      setPrevValue(value);
      return;
    }

    // Сравниваем числовые значения
    const currentNum = typeof value === 'number' ? value : parseFloat(value.toString().replace(/[^0-9.-]/g, ''));
    const prevNum = typeof prevValue === 'number' ? prevValue : parseFloat(prevValue.toString().replace(/[^0-9.-]/g, ''));

    if (!isNaN(currentNum) && !isNaN(prevNum) && currentNum !== prevNum) {
      // Определяем направление изменения
      const isIncrease = currentNum > prevNum;
      const newAnimationClass = isIncrease ? 'animate-price-increase' : 'animate-price-decrease';
      
      setAnimationClass(newAnimationClass);
      
      // Убираем анимацию через указанное время
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
      
      timeoutRef.current = setTimeout(() => {
        setAnimationClass('');
      }, duration);
    }

    setPrevValue(value);
  }, [value, prevValue, enableAnimation, duration]);

  useEffect(() => {
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  const displayValue = () => {
    if (typeof value === 'number' && format) {
      return format(value);
    }
    return value;
  };

  return (
    <span className={cn(className, animationClass)}>
      {children || displayValue()}
    </span>
  );
};

export default AnimatedNumber;