import React, { useCallback, useMemo, useState, useEffect, useRef } from 'react';
import { FixedSizeList as List } from 'react-window';
import { FixedSizeGrid as Grid } from 'react-window';
import AutoSizer from 'react-virtualized-auto-sizer';
import InfiniteLoader from 'react-window-infinite-loader';
import { cn } from '@/lib/utils';

// 项目接口
interface VirtualizedItem {
  id: string | number;
  [key: string]: any;
}

// 列表项渲染器属性
interface ListItemProps {
  index: number;
  style: React.CSSProperties;
  data: {
    items: VirtualizedItem[];
    renderItem: (item: VirtualizedItem, index: number) => React.ReactNode;
    getItemKey?: (item: VirtualizedItem, index: number) => string | number;
  };
}

// 网格项渲染器属性
interface GridItemProps {
  columnIndex: number;
  rowIndex: number;
  style: React.CSSProperties;
  data: {
    items: VirtualizedItem[];
    columns: number;
    renderItem: (item: VirtualizedItem, index: number) => React.ReactNode;
    getItemKey?: (item: VirtualizedItem, index: number) => string | number;
  };
}

// 虚拟化列表属性
interface VirtualizedListProps {
  items: VirtualizedItem[];
  renderItem: (item: VirtualizedItem, index: number) => React.ReactNode;
  itemHeight?: number;
  itemSize?: number;
  height?: number | string;
  width?: number | string;
  className?: string;
  overscanCount?: number;
  getItemKey?: (item: VirtualizedItem, index: number) => string | number;
  onScroll?: (scrollInfo: { scrollTop: number; scrollLeft: number }) => void;
  estimatedItemSize?: number;
  layout?: 'vertical' | 'horizontal' | 'grid';
  columns?: number;
  rowHeight?: number;
  gap?: number;
  infiniteLoad?: boolean;
  hasNextPage?: boolean;
  isNextPageLoading?: boolean;
  loadNextPage?: () => Promise<void>;
  minimumBatchSize?: number;
  threshold?: number;
}

// 列表项渲染器
const ListItem: React.FC<ListItemProps> = ({ index, style, data }) => {
  const { items, renderItem, getItemKey } = data;
  const item = items[index];
  const key = getItemKey ? getItemKey(item, index) : item.id || index;

  return (
    <div style={style} key={key}>
      {renderItem(item, index)}
    </div>
  );
};

// 网格项渲染器
const GridItem: React.FC<GridItemProps> = ({ columnIndex, rowIndex, style, data }) => {
  const { items, columns, renderItem, getItemKey } = data;
  const index = rowIndex * columns + columnIndex;

  if (index >= items.length) {
    return null;
  }

  const item = items[index];
  const key = getItemKey ? getItemKey(item, index) : item.id || index;

  return (
    <div
      style={{
        ...style,
        padding: data.gap ? data.gap / 2 : 0,
        boxSizing: 'border-box'
      }}
      key={key}
    >
      {renderItem(item, index)}
    </div>
  );
};

// 主要的虚拟化列表组件
const VirtualizedList: React.FC<VirtualizedListProps> = ({
  items,
  renderItem,
  itemHeight = 60,
  itemSize = 60,
  height = 400,
  width = '100%',
  className,
  overscanCount = 5,
  getItemKey,
  onScroll,
  estimatedItemSize,
  layout = 'vertical',
  columns = 2,
  rowHeight = 200,
  gap = 8,
  infiniteLoad = false,
  hasNextPage = false,
  isNextPageLoading = false,
  loadNextPage,
  minimumBatchSize = 5,
  threshold = 8
}) => {
  const [containerSize, setContainerSize] = useState({ width: 0, height: 0 });
  const containerRef = useRef<HTMLDivElement>(null);

  // 更新容器尺寸
  useEffect(() => {
    const updateSize = () => {
      if (containerRef.current) {
        setContainerSize({
          width: containerRef.current.clientWidth,
          height: containerRef.current.clientHeight
        });
      }
    };

    updateSize();
    const resizeObserver = new ResizeObserver(updateSize);
    if (containerRef.current) {
      resizeObserver.observe(containerRef.current);
    }

    return () => resizeObserver.disconnect();
  }, []);

  // 计算网格项目尺寸
  const gridItemSize = useMemo(() => {
    if (layout === 'grid' && containerSize.width > 0) {
      const totalGap = gap * (columns + 1);
      const itemWidth = (containerSize.width - totalGap) / columns;
      return { width: itemWidth, height: rowHeight };
    }
    return { width: 0, height: rowHeight };
  }, [layout, columns, rowHeight, gap, containerSize.width]);

  // 无限加载功能
  const InfiniteLoaderComponent = useMemo(() => {
    if (!infiniteLoad || !loadNextPage) {
      return null;
    }

    return ({ children }: { children: React.ReactNode }) => (
      <InfiniteLoader
        isItemLoaded={(index) => !hasNextPage || index < items.length}
        itemCount={hasNextPage ? items.length + 1 : items.length}
        loadMoreItems={async () => {
          if (isNextPageLoading) return;
          await loadNextPage();
        }}
        minimumBatchSize={minimumBatchSize}
        threshold={threshold}
      >
        {({ onItemsRendered, ref }) => (
          <div ref={ref} style={{ height: '100%', width: '100%' }}>
            {React.cloneElement(children as React.ReactElement, { onItemsRendered })}
          </div>
        )}
      </InfiniteLoader>
    );
  }, [infiniteLoad, hasNextPage, isNextPageLoading, loadNextPage, items.length, minimumBatchSize, threshold]);

  // 渲染虚拟化内容
  const renderVirtualizedContent = useCallback((onItemsRendered?: (params: any) => void) => {
    const commonData = {
      items,
      renderItem,
      getItemKey,
      gap
    };

    if (layout === 'grid') {
      return (
        <Grid
          columnCount={columns}
          columnWidth={gridItemSize.width}
          height={typeof height === 'number' ? height : containerSize.height}
          rowCount={Math.ceil(items.length / columns)}
          rowHeight={gridItemSize.height + gap}
          width={typeof width === 'number' ? width : containerSize.width}
          overscanCount={overscanCount}
          onScroll={onScroll}
          onItemsRendered={onItemsRendered}
          className={cn('scrollbar-thin scrollbar-thumb-gray-300 scrollbar-track-gray-100', className)}
          itemData={commonData}
        >
          {GridItem}
        </Grid>
      );
    }

    const isHorizontal = layout === 'horizontal';

    return (
      <List
        height={typeof height === 'number' ? height : containerSize.height}
        width={typeof width === 'number' ? width : containerSize.width}
        itemCount={items.length}
        itemSize={itemSize || itemHeight}
        layout={isHorizontal ? 'horizontal' : 'vertical'}
        overscanCount={overscanCount}
        onScroll={onScroll}
        onItemsRendered={onItemsRendered}
        className={cn('scrollbar-thin scrollbar-thumb-gray-300 scrollbar-track-gray-100', className)}
        itemData={commonData}
        estimatedItemSize={estimatedItemSize}
      >
        {ListItem}
      </List>
    );
  }, [
    items,
    renderItem,
    getItemKey,
    layout,
    columns,
    gridItemSize,
    height,
    width,
    itemSize,
    itemHeight,
    overscanCount,
    onScroll,
    estimatedItemSize,
    gap,
    className,
    containerSize
  ]);

  if (infiniteLoad && InfiniteLoaderComponent) {
    return (
      <div
        ref={containerRef}
        className={cn('w-full h-full', className)}
        style={{ height, width }}
      >
        <AutoSizer>
          {({ height: autoHeight, width: autoWidth }) => (
            <InfiniteLoaderComponent>
              {({ onItemsRendered }: { onItemsRendered?: (params: any) => void }) =>
                renderVirtualizedContent(onItemsRendered)
              }
            </InfiniteLoaderComponent>
          )}
        </AutoSizer>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={cn('w-full h-full', className)}
      style={{ height, width }}
    >
      <AutoSizer>
        {({ height: autoHeight, width: autoWidth }) =>
          renderVirtualizedContent()
        }
      </AutoSizer>
    </div>
  );
};

// 优化的表格虚拟化组件
interface VirtualizedTableProps {
  columns: Array<{
    key: string;
    label: string;
    width: number;
    minWidth?: number;
    maxWidth?: number;
    resizable?: boolean;
  }>;
  data: any[];
  rowHeight?: number;
  height?: number | string;
  width?: number | string;
  className?: string;
  onRowClick?: (row: any, index: number) => void;
  onSort?: (columnKey: string, direction: 'asc' | 'desc') => void;
  sortColumn?: string;
  sortDirection?: 'asc' | 'desc';
  selectable?: boolean;
  selectedRows?: Set<string | number>;
  onSelectionChange?: (selectedRows: Set<string | number>) => void;
}

export const VirtualizedTable: React.FC<VirtualizedTableProps> = ({
  columns,
  data,
  rowHeight = 50,
  height = 400,
  width = '100%',
  className,
  onRowClick,
  onSort,
  sortColumn,
  sortDirection,
  selectable = false,
  selectedRows = new Set(),
  onSelectionChange
}) => {
  const [containerWidth, setContainerWidth] = useState(0);

  // 渲染表头
  const renderHeader = () => (
    <div className="flex bg-gray-50 border-b border-gray-200">
      {selectable && (
        <div className="w-12 px-4 py-3 border-r border-gray-200">
          <input
            type="checkbox"
            checked={selectedRows.size === data.length && data.length > 0}
            onChange={(e) => {
              if (e.target.checked) {
                const allIds = new Set(data.map((row, index) => row.id || index));
                onSelectionChange?.(allIds);
              } else {
                onSelectionChange?.(new Set());
              }
            }}
            className="rounded border-gray-300"
          />
        </div>
      )}
      {columns.map((column) => (
        <div
          key={column.key}
          className="px-4 py-3 font-medium text-gray-700 border-r border-gray-200 flex items-center"
          style={{
            width: column.width,
            minWidth: column.minWidth,
            maxWidth: column.maxWidth
          }}
        >
          <span className="flex-1">{column.label}</span>
          {onSort && (
            <button
              onClick={() => {
                const direction = sortColumn === column.key && sortDirection === 'asc' ? 'desc' : 'asc';
                onSort(column.key, direction);
              }}
              className="ml-2 text-gray-400 hover:text-gray-600"
            >
              {sortColumn === column.key ? (
                sortDirection === 'asc' ? '↑' : '↓'
              ) : (
                '↕'
              )}
            </button>
          )}
        </div>
      ))}
    </div>
  );

  // 渲染表格行
  const renderRow = ({ index, style }: { index: number; style: React.CSSProperties }) => {
    const row = data[index];
    const rowId = row.id || index;
    const isSelected = selectedRows.has(rowId);

    return (
      <div
        style={style}
        className={cn(
          'flex border-b border-gray-100 hover:bg-gray-50 cursor-pointer',
          isSelected && 'bg-blue-50'
        )}
        onClick={() => onRowClick?.(row, index)}
      >
        {selectable && (
          <div className="w-12 px-4 py-3 border-r border-gray-200 flex items-center">
            <input
              type="checkbox"
              checked={isSelected}
              onChange={(e) => {
                e.stopPropagation();
                const newSelected = new Set(selectedRows);
                if (e.target.checked) {
                  newSelected.add(rowId);
                } else {
                  newSelected.delete(rowId);
                }
                onSelectionChange?.(newSelected);
              }}
              className="rounded border-gray-300"
            />
          </div>
        )}
        {columns.map((column) => (
          <div
            key={column.key}
            className="px-4 py-3 border-r border-gray-200 flex items-center text-sm text-gray-900"
            style={{
              width: column.width,
              minWidth: column.minWidth,
              maxWidth: column.maxWidth,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap'
            }}
          >
            {row[column.key]}
          </div>
        ))}
      </div>
    );
  };

  return (
    <div className={cn('border border-gray-200 rounded-lg overflow-hidden', className)} style={{ height, width }}>
      {renderHeader()}
      <div style={{ height: `calc(100% - ${rowHeight}px)` }}>
        <AutoSizer>
          {({ height: autoHeight, width: autoWidth }) => (
            <List
              height={autoHeight}
              width={autoWidth}
              itemCount={data.length}
              itemSize={rowHeight}
              overscanCount={10}
              itemData={data}
            >
              {renderRow}
            </List>
          )}
        </AutoSizer>
      </div>
    </div>
  );
};

export default VirtualizedList;