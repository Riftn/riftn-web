>
        );
      })}
    </div>
  );
}
        onTouchCancel={() => {
          const moved = touch.current?.axis === 'x';
          touch.current = null;
          if (!moved) return;
          place(index, true);
          emitTabDrag(index, true);
        }}
    if (start.axis === 'y') return;
