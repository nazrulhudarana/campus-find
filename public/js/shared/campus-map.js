window.CampusFindMap = (() => {
  const MAIN_BUILDING_COORDS = [23.7692668, 90.4049922];
  const TEXTILE_OLD_BUILDING_COORDS = [23.7686111, 90.4043639];

  const SEU_SPOTS = [
    {
      id: 'main-building',
      name: 'Main Building',
      subtitle: 'Southeast University Main Building',
      lat: MAIN_BUILDING_COORDS[0],
      lng: MAIN_BUILDING_COORDS[1],
      color: '#1261D6'
    },
    {
      id: 'textile-old-building',
      name: 'Textile Old Building',
      subtitle: '23°46\'07.0"N 90°24\'15.71"E • Textile Old Building',
      lat: TEXTILE_OLD_BUILDING_COORDS[0],
      lng: TEXTILE_OLD_BUILDING_COORDS[1],
      color: '#FF7900'
    },
    {
      id: 'cafeteria',
      name: 'Cafeteria',
      subtitle: '23°46\'10.9"N 90°24\'16.8"E • Cafeteria',
      lat: 23.7696944,
      lng: 90.4046667,
      color: '#0ea5e9'
    },
    {
      id: 'central-library',
      name: 'Central Library',
      subtitle: '23°46\'08.9"N 90°24\'17.0"E • Central Library',
      lat: 23.7691389,
      lng: 90.4047222,
      color: '#7c3aed'
    },
    {
      id: 'male-prayer-room',
      name: 'Male Prayer Room',
      subtitle: '23°46\'08.6"N 90°24\'16.6"E • Male Prayer Room',
      lat: 23.7690556,
      lng: 90.4046111,
      color: '#0d9488'
    },
    {
      id: 'pharmacy-library',
      name: 'Pharmacy Library',
      subtitle: '23°46\'08.9"N 90°24\'17.1"E • Pharmacy Library',
      lat: 23.7691389,
      lng: 90.40475,
      color: '#db2777'
    }
  ];

  const SPOT_COORDS = SEU_SPOTS.reduce((acc, spot) => {
    acc[spot.name] = [spot.lat, spot.lng];
    return acc;
  }, {});

  const getInitials = (name = '') => {
    const parts = String(name || 'SU')
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    if (parts.length === 0) return 'SU';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  };

  const resolveReporterAvatar = (item, savedUser) => {
    const rep = item?.reporter && typeof item.reporter === 'object' ? item.reporter : {};
    const me = savedUser || window.CampusFindSession?.getSavedUser() || {};
    const repId = String(rep._id || rep.id || item?.reporter || '');
    const myId = String(me._id || me.id || '');

    if (rep.avatarUrl) return String(rep.avatarUrl).trim();
    if (myId && repId && myId === repId && me.avatarUrl) {
      return String(me.avatarUrl).trim();
    }
    return '';
  };

  const renderAvatarBadgeHtml = (name, avatarUrl, sizeClass = '', ringColor = '') => {
    const initials = getInitials(name);
    const safeUrl = String(avatarUrl || '').trim();
    const borderStyle = ringColor ? `border: 2.5px solid ${ringColor};` : '';

    if (safeUrl) {
      return `
        <span class="cf-avatar-badge-wrap ${sizeClass}" style="${borderStyle}">
          <img
            src="${safeUrl}"
            alt="${name || 'User'}"
            class="cf-avatar-img"
            onerror="this.style.display='none'; this.nextElementSibling.style.display='grid';"
          />
          <span class="cf-initials-circle" style="display:none;">${initials}</span>
        </span>
      `;
    }
    return `
      <span class="cf-avatar-badge-wrap ${sizeClass}" style="${borderStyle}">
        <span class="cf-initials-circle">${initials}</span>
      </span>
    `;
  };

  const createLeafletMap = (target, { center = MAIN_BUILDING_COORDS, zoom = 18, zoomControl = true } = {}) => {
    if (!window.L) return null;
    const map = window.L.map(target, { center, zoom, zoomControl });
    window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap'
    }).addTo(map);
    return map;
  };

  const addCampusSpotMarkers = (layerGroup) => {
    if (!window.L || !layerGroup) return;
    SEU_SPOTS.forEach((spot) => {
      window.L.circleMarker([spot.lat, spot.lng], {
        radius: 8,
        color: '#ffffff',
        weight: 2,
        fillColor: spot.color,
        fillOpacity: 0.92
      })
        .bindPopup(
          `<div class="cf-map-popup-card">
            <div class="cf-map-popup-body">
              <strong>${spot.name}</strong>
              <small>${spot.subtitle}</small>
            </div>
          </div>`,
          { className: 'cf-clean-popup' }
        )
        .bindTooltip(spot.name)
        .addTo(layerGroup);
    });
  };

  const initLocationPicker = ({
    mapId,
    latInputId,
    lngInputId,
    labelInputId,
    buildingSelectId,
    chipSelector = '.spot-chip',
    defaultCoords = MAIN_BUILDING_COORDS
  }) => {
    const map = createLeafletMap(mapId, { center: defaultCoords, zoom: 18 });
    if (!map) return null;

    const marker = window.L.marker(defaultCoords, { draggable: true }).addTo(map);
    const latInput = document.getElementById(latInputId);
    const lngInput = document.getElementById(lngInputId);
    const labelInput = document.getElementById(labelInputId);
    const bldgSel = document.getElementById(buildingSelectId);

    const setSpot = (lat, lng, label) => {
      if (latInput) latInput.value = lat;
      if (lngInput) lngInput.value = lng;
      if (label) {
        if (labelInput) labelInput.value = label;
        if (bldgSel && SPOT_COORDS[label]) {
          bldgSel.value = label;
        }
      }
      marker.setLatLng([lat, lng]);
      map.setView([lat, lng], 18);
    };

    bldgSel?.addEventListener('change', (e) => {
      const coords = SPOT_COORDS[e.target.value];
      if (coords) {
        setSpot(coords[0], coords[1], e.target.value);
      }
    });

    map.on('click', (e) => {
      setSpot(e.latlng.lat.toFixed(7), e.latlng.lng.toFixed(7));
    });

    marker.on('dragend', () => {
      const pos = marker.getLatLng();
      if (latInput) latInput.value = pos.lat.toFixed(7);
      if (lngInput) lngInput.value = pos.lng.toFixed(7);
    });

    document.querySelectorAll(chipSelector).forEach((chip) => {
      chip.addEventListener('click', () => {
        setSpot(Number(chip.dataset.lat), Number(chip.dataset.lng), chip.dataset.name);
      });
    });

    return { map, marker, setSpot };
  };

  return {
    MAIN_BUILDING_COORDS,
    TEXTILE_OLD_BUILDING_COORDS,
    SEU_SPOTS,
    SPOT_COORDS,
    getInitials,
    resolveReporterAvatar,
    renderAvatarBadgeHtml,
    createLeafletMap,
    addCampusSpotMarkers,
    initLocationPicker
  };
})();
