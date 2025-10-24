import { useEffect, useRef, useCallback, useState, useMemo } from 'react';
import { debounce, throttle } from 'lodash';

// 性能监控接口
interface PerformanceMetrics {
  renderTime: number;
  componentCount: number;
  reRenderCount: number;
  memoryUsage?: number;
  lastUpdated: number;
}

// 选项接口
interface PerformanceOptions {
  enableMetrics?: boolean;
  enableDebounce?: boolean;
  enableThrottle?: boolean;
  debounceDelay?: number;
  throttleDelay?: number;
  trackReRenders?: boolean;
  trackMemory?: boolean;
}

// 默认选项
const DEFAULT_OPTIONS: PerformanceOptions = {
  enableMetrics: process.env.NODE_ENV === 'development',
  enableDebounce: true,
  enableThrottle: true,
  debounceDelay: 300,
  throttleDelay: 16,
  trackReRenders: true,
  trackMemory: false
};

// 性能监控Hook
export const usePerformanceMonitor = (componentName: string, options: PerformanceOptions = {}) => {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  const renderCount = useRef(0);
  const startTime = useRef<number>(Date.now());
  const [metrics, setMetrics] = useState<PerformanceMetrics>({
    renderTime: 0,
    componentCount: 0,
    reRenderCount: 0,
    lastUpdated: Date.now()
  });

  // 跟踪渲染
  useEffect(() => {
    if (!opts.enableMetrics) return;

    renderCount.current++;
    const renderTime = Date.now() - startTime.current;
    const memoryUsage = opts.trackMemory && (performance as any).memory ?
      (performance as any).memory.usedJSHeapSize : undefined;

    setMetrics(prev => ({
      renderTime,
      componentCount: prev.componentCount + 1,
      reRenderCount: renderCount.current,
      memoryUsage,
      lastUpdated: Date.now()
    }));

    // 开发环境下输出性能警告
    if (process.env.NODE_ENV === 'development') {
      if (renderTime > 16) {
        console.warn(`⚠️ Slow render detected in ${componentName}: ${renderTime}ms`);
      }
      if (renderCount.current > 10) {
        console.warn(`⚠️ High re-render count in ${componentName}: ${renderCount.current}`);
      }
    }

    startTime.current = Date.now();
  });

  return {
    metrics,
    renderCount: renderCount.current,
    resetMetrics: useCallback(() => {
      renderCount.current = 0;
      startTime.current = Date.now();
      setMetrics({
        renderTime: 0,
        componentCount: 0,
        reRenderCount: 0,
        lastUpdated: Date.now()
      });
    }, [])
  };
};

// 防抖Hook
export const useDebounce = <T extends (...args: any[]) => any>(
  callback: T,
  delay: number = 300,
  deps: React.DependencyList = []
): T => {
  const callbackRef = useRef(callback);
  callbackRef.current = callback;

  return useMemo(
    () => debounce((...args: Parameters<T>) => callbackRef.current(...args), delay) as T,
    [delay, ...deps]
  );
};

// 节流Hook
export const useThrottle = <T extends (...args: any[]) => any>(
  callback: T,
  delay: number = 16,
  deps: React.DependencyList = []
): T => {
  const callbackRef = useRef(callback);
  callbackRef.current = callback;

  return useMemo(
    () => throttle((...args: Parameters<T>) => callbackRef.current(...args), delay) as T,
    [delay, ...deps]
  );
};

// 懒加载Hook
export const useLazyLoad = (
  threshold: number = 0.1,
  rootMargin: string = '50px'
) => {
  const [isIntersecting, setIsIntersecting] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);
  const elementRef = useRef<HTMLElement>();

  useEffect(() => {
    const element = elementRef.current;
    if (!element) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !hasLoaded) {
          setIsIntersecting(true);
          setHasLoaded(true);
        }
      },
      {
        threshold,
        rootMargin
      }
    );

    observer.observe(element);

    return () => observer.disconnect();
  }, [threshold, rootMargin, hasLoaded]);

  return {
    ref: elementRef,
    isIntersecting,
    hasLoaded,
    reset: () => {
      setHasLoaded(false);
      setIsIntersecting(false);
    }
  };
};

// 虚拟滚动Hook
export const useVirtualScroll = (
  items: any[],
  itemHeight: number,
  containerHeight: number,
  overscan: number = 5
) => {
  const [scrollTop, setScrollTop] = useState(0);

  const visibleRange = useMemo(() => {
    const startIndex = Math.max(0, Math.floor(scrollTop / itemHeight) - overscan);
    const endIndex = Math.min(
      items.length - 1,
      Math.ceil((scrollTop + containerHeight) / itemHeight) + overscan
    );

    return { startIndex, endIndex };
  }, [items.length, itemHeight, containerHeight, scrollTop, overscan]);

  const visibleItems = useMemo(() => {
    return items.slice(visibleRange.startIndex, visibleRange.endIndex + 1).map((item, index) => ({
      item,
      index: visibleRange.startIndex + index
    }));
  }, [items, visibleRange]);

  const handleScroll = useCallback((e: React.UIEvent<HTMLDivElement>) => {
    setScrollTop(e.currentTarget.scrollTop);
  }, []);

  return {
    visibleItems,
    totalHeight: items.length * itemHeight,
    handleScroll,
    startIndex: visibleRange.startIndex,
    endIndex: visibleRange.endIndex
  };
};

// 内存监控Hook
export const useMemoryMonitor = (interval: number = 5000) => {
  const [memoryInfo, setMemoryInfo] = useState<{
    used: number;
    total: number;
    limit: number;
  } | null>(null);

  useEffect(() => {
    if (!(performance as any).memory) return;

    const updateMemoryInfo = () => {
      const memory = (performance as any).memory;
      setMemoryInfo({
        used: memory.usedJSHeapSize,
        total: memory.totalJSHeapSize,
        limit: memory.jsHeapSizeLimit
      });
    };

    updateMemoryInfo();
    const intervalId = setInterval(updateMemoryInfo, interval);

    return () => clearInterval(intervalId);
  }, [interval]);

  const memoryPercentage = memoryInfo ?
    (memoryInfo.used / memoryInfo.limit) * 100 : 0;

  return {
    memoryInfo,
    memoryPercentage,
    isHighMemoryUsage: memoryPercentage > 80
  };
};

// 网络状态监控Hook
export const useNetworkStatus = () => {
  const [networkInfo, setNetworkInfo] = useState({
    online: navigator.onLine,
    effectiveType: '4g' as NetworkInformation['effectiveType'],
    downlink: 10,
    rtt: 100,
    saveData: false
  });

  useEffect(() => {
    const updateNetworkInfo = () => {
      const connection = (navigator as any).connection ||
                        (navigator as any).mozConnection ||
                        (navigator as any).webkitConnection;

      setNetworkInfo({
        online: navigator.onLine,
        effectiveType: connection?.effectiveType || '4g',
        downlink: connection?.downlink || 10,
        rtt: connection?.rtt || 100,
        saveData: connection?.saveData || false
      });
    };

    const handleOnline = () => {
      setNetworkInfo(prev => ({ ...prev, online: true }));
    };

    const handleOffline = () => {
      setNetworkInfo(prev => ({ ...prev, online: false }));
    };

    const handleConnectionChange = () => {
      updateNetworkInfo();
    };

    updateNetworkInfo();

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    const connection = (navigator as any).connection;
    if (connection) {
      connection.addEventListener('change', handleConnectionChange);
    }

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      if (connection) {
        connection.removeEventListener('change', handleConnectionChange);
      }
    };
  }, []);

  return {
    ...networkInfo,
    isSlowConnection: networkInfo.effectiveType === 'slow-2g' ||
                      networkInfo.effectiveType === '2g' ||
                      networkInfo.saveData
  };
};

// 优化图片预加载Hook
export const useImagePreloader = (urls: string[]) => {
  const [loadedImages, setLoadedImages] = useState<Set<string>>(new Set());
  const [loadingImages, setLoadingImages] = useState<Set<string>>(new Set());
  const [failedImages, setFailedImages] = useState<Set<string>>(new Set());

  const preloadImage = useCallback((url: string) => {
    if (loadedImages.has(url) || loadingImages.has(url)) return;

    setLoadingImages(prev => new Set(prev).add(url));

    const img = new Image();
    img.onload = () => {
      setLoadedImages(prev => new Set(prev).add(url));
      setLoadingImages(prev => {
        const newSet = new Set(prev);
        newSet.delete(url);
        return newSet;
      });
    };
    img.onerror = () => {
      setFailedImages(prev => new Set(prev).add(url));
      setLoadingImages(prev => {
        const newSet = new Set(prev);
        newSet.delete(url);
        return newSet;
      });
    };
    img.src = url;
  }, [loadedImages, loadingImages]);

  useEffect(() => {
    urls.forEach(preloadImage);
  }, [urls, preloadImage]);

  return {
    loadedImages,
    loadingImages,
    failedImages,
    isAllLoaded: loadedImages.size === urls.length,
    preloadImage
  };
};

// 批量状态更新Hook
export const useBatchedUpdates = () => {
  const [pendingUpdates, setPendingUpdates] = useState<Array<() => void>>([]);
  const timeoutRef = useRef<NodeJS.Timeout>();

  const batchUpdate = useCallback((update: () => void) => {
    setPendingUpdates(prev => [...prev, update]);

    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
    }

    timeoutRef.current = setTimeout(() => {
      setPendingUpdates(updates => {
        updates.forEach(update => update());
        return [];
      });
    }, 0);
  }, []);

  useEffect(() => {
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  return { batchUpdate };
};

// 首屏性能监控Hook
export const useFirstPaintMetrics = () => {
  const [metrics, setMetrics] = useState<{
    firstPaint: number | null;
    firstContentfulPaint: number | null;
    firstMeaningfulPaint: number | null;
    largestContentfulPaint: number | null;
  }>({
    firstPaint: null,
    firstContentfulPaint: null,
    firstMeaningfulPaint: null,
    largestContentfulPaint: null
  });

  useEffect(() => {
    const observer = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        switch (entry.entryType) {
          case 'paint':
            if (entry.name === 'first-paint') {
              setMetrics(prev => ({ ...prev, firstPaint: entry.startTime }));
            } else if (entry.name === 'first-contentful-paint') {
              setMetrics(prev => ({ ...prev, firstContentfulPaint: entry.startTime }));
            }
            break;
          case 'largest-contentful-paint':
            setMetrics(prev => ({ ...prev, largestContentfulPaint: entry.startTime }));
            break;
        }
      }
    });

    observer.observe({ entryTypes: ['paint', 'largest-contentful-paint'] });

    return () => observer.disconnect();
  }, []);

  return metrics;
};

// 性能评分Hook
export const usePerformanceScore = () => {
  const [score, setScore] = useState(0);
  const [grade, setGrade] = useState<'A' | 'B' | 'C' | 'D' | 'F'>('C');

  useEffect(() => {
    const calculateScore = async () => {
      if ('getEntriesByType' in performance) {
        // 计算First Contentful Paint
        const fcpEntries = performance.getEntriesByType('paint')
          .filter((entry: any) => entry.name === 'first-contentful-paint');

        // 计算Largest Contentful Paint
        const lcpEntries = performance.getEntriesByType('largest-contentful-paint');

        // 计算Cumulative Layout Shift
        const clsEntries = performance.getEntriesByType('layout-shift');
        const cls = clsEntries.reduce((sum: number, entry: any) => sum + entry.value, 0);

        // 计算First Input Delay
        const fidEntries = performance.getEntriesByType('first-input');

        let totalScore = 100;

        // FCP评分 (0-1800ms = 100分, 超过1800ms递减)
        if (fcpEntries.length > 0) {
          const fcp = fcpEntries[0].startTime;
          if (fcp > 1800) totalScore -= Math.min(25, (fcp - 1800) / 100);
        }

        // LCP评分 (0-2500ms = 100分, 超过2500ms递减)
        if (lcpEntries.length > 0) {
          const lcp = (lcpEntries[0] as any).startTime;
          if (lcp > 2500) totalScore -= Math.min(25, (lcp - 2500) / 100);
        }

        // CLS评分 (0-0.1 = 100分, 超过0.1递减)
        if (cls > 0.1) totalScore -= Math.min(25, (cls - 0.1) * 250);

        // FID评分 (0-100ms = 100分, 超过100ms递减)
        if (fidEntries.length > 0) {
          const fid = (fidEntries[0] as any).processingStart - (fidEntries[0] as any).startTime;
          if (fid > 100) totalScore -= Math.min(25, (fid - 100) / 4);
        }

        totalScore = Math.max(0, Math.min(100, totalScore));
        setScore(Math.round(totalScore));

        // 确定等级
        if (totalScore >= 90) setGrade('A');
        else if (totalScore >= 80) setGrade('B');
        else if (totalScore >= 70) setGrade('C');
        else if (totalScore >= 60) setGrade('D');
        else setGrade('F');
      }
    };

    calculateScore();

    // 定期更新评分
    const interval = setInterval(calculateScore, 5000);
    return () => clearInterval(interval);
  }, []);

  return { score, grade };
};