import React, { useState, useRef, useEffect } from 'react';

/**
 * Combobox — text input with an autocomplete dropdown.
 * Accepts any typed value (free-text) OR a selection from the list.
 * onSelect fires only when the user explicitly picks from the dropdown.
 */
export default function Combobox({
  value = '',
  onChange,
  onSelect,
  options = [],
  placeholder,
  className,
  style,
  required,
  type = 'text',
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef();

  useEffect(() => {
    function handler(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const q = value.toLowerCase();
  const filtered = options.filter(o => o.toLowerCase().includes(q) && o !== value);
  const showAll   = q === '';
  const visible   = showAll ? options : filtered;

  function handleChange(e) {
    onChange(e.target.value);
    setOpen(true);
  }

  function handleSelect(opt) {
    onChange(opt);
    onSelect?.(opt);
    setOpen(false);
  }

  const showDropdown = open && visible.length > 0;

  return (
    <div ref={containerRef} className="relative">
      <input
        type={type}
        autoComplete="off"
        className={className}
        style={style}
        value={value}
        onChange={handleChange}
        onFocus={() => setOpen(true)}
        onKeyDown={e => e.key === 'Escape' && setOpen(false)}
        placeholder={placeholder}
        required={required}
      />
      {showDropdown && (
        <ul
          className="absolute left-0 right-0 z-[200] rounded-lg overflow-auto"
          style={{
            top: 'calc(100% + 3px)',
            background: 'var(--bg)',
            border: '0.5px solid var(--border)',
            boxShadow: 'var(--shadow)',
            maxHeight: 192,
          }}
        >
          {visible.slice(0, 25).map(opt => (
            <li
              key={opt}
              onMouseDown={e => { e.preventDefault(); handleSelect(opt); }}
              className="px-3 py-2 text-sm cursor-pointer truncate"
              style={{ color: 'var(--text)' }}
              onMouseEnter={e => e.currentTarget.style.background = 'var(--bg-secondary)'}
              onMouseLeave={e => e.currentTarget.style.background = ''}
            >
              {opt}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
