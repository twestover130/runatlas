// The source is immutable. Each preview is rebuilt from the recorded line.
let remix = null;

function routeVariant(track, target, mode) {
  const distance = lengthOf(track);
  if (!Number.isFinite(distance) || distance < 10) throw Error('Choose a longer GPS track.');
  if (!Number.isFinite(target) || target < 200 || target > 100000) {
    throw Error('Enter a distance from 0.2 to 100 km (0.125 to 62.13 mi).');
  }
  const difference = target - distance;
  // Treat the original distance rounded to the displayed precision as unchanged.
  if (mode === 'auto') mode = difference < -1 ? 'return' : 'extend';
  if (mode === 'part') {
    if (difference > 1) throw Error('Choose a shorter distance or switch to Best fit to add distance.');
    return {points:shorten(track,target), style:'One way', note:'Stop when you reach the marked finish.'};
  }
  if (mode === 'return') {
    if (target > 2 * distance + 1) throw Error('This goes past the end of the track. Use Best fit for repeated sections.');
    const outward = shorten(track,target / 2);
    const points = outward.concat(outward.slice(0,-1).reverse());
    return {points, turn:outward.at(-1), style:'Out & back', turnAfter:lengthOf(outward)};
  }
  if (difference < -1) throw Error('To shorten this run, choose Out & back or Finish along route.');
  if (difference <= 1) return {points:track, style:'Original', note:'Follow the full route to its original finish.'};

  // Retrace from the finish, then return along the same GPS points. Never
  // connect nearby endpoints across a barrier or invent a road between them.
  const backward = track.slice().reverse();
  const repeats = Math.floor(difference / (2 * distance));
  const extra = difference / 2 - repeats * distance;
  if (repeats > 100 || (2 * repeats + 3) * track.length > 300000) {
    throw Error('Choose a longer base route or reduce the target distance.');
  }
  const points = track.slice();
  function appendLeg(line) {
    for (let i = 1; i < line.length; i++) points.push(line[i]);
  }
  for (let i = 0; i < repeats; i++) {
    appendLeg(backward);
    appendLeg(track);
  }
  const tail = shorten(backward,extra);
  if (extra > 0.01) {
    appendLeg(tail);
    appendLeg(tail.slice().reverse());
  }
  return {points,style:'Extended',repeats,extra,turn:extra > 0.01 ? tail.at(-1) : null};
}

function variantNote(route) {
  if (route.note) return route.note;
  if (route.turnAfter) return 'Turn around at ' + fmt(route.turnAfter) + ' and return to the start.';
  const steps = ['Complete the original route.'];
  if (route.repeats) steps.push('Run the whole route backward and forward ' + route.repeats + (route.repeats === 1 ? ' time.' : ' times.'));
  if (route.extra > 0.01) steps.push('From the finish, retrace ' + fmt(route.extra) + ', then turn back to finish there again.');
  return steps.join(' ');
}

function startRemix(source, preferredUnit) {
  if (!source.points || source.points.length < 2 || !lengthOf(source.points)) return;
  $('source-error').textContent = '';
  $('from-workout').open = false;
  choose(source.points[0],source.name);
  unit = preferredUnit === 'km' ? 'km' : 'mi';
  $('unit').value = $('goal-unit').value = unit;
  const distance = lengthOf(source.points);
  remix = {source, distance, label:source.name || 'Saved route'};
  document.body.classList.add('remixing');
  $('remix').hidden = false;
  $('original-name').textContent = remix.label;
  $('pattern').value = 'auto';
  $('reverse').checked = false;
  $('goal').value = (distance / (unit === 'mi' ? 1609.344 : 1000)).toFixed(3);
  const saveOriginal = saveButton(source,remix.label);
  saveOriginal.type = 'button';
  saveOriginal.textContent = 'Save original';
  $('save-original').replaceChildren(saveOriginal);
  previewRemix();
  $('remix').scrollIntoView({block:'start'});
}

function endRemix() {
  if (!remix) return;
  remix = null;
  $('start-run-map').disabled = false;
  $('remix').hidden = true;
  document.body.classList.remove('remixing');
  $('save-original').replaceChildren();
}

function previewRemix() {
  if (!remix) return;
  const {source,distance,label} = remix;
  const track = $('reverse').checked ? source.points.slice().reverse() : source.points;
  const target = $('goal').valueAsNumber * (unit === 'mi' ? 1609.344 : 1000);
  $('original-length').textContent = fmt(distance);
  $('mapstate').textContent = 'Build a run';
  $('chosen').textContent = label;
  start = track[0];
  marker.setLatLng(start).bindTooltip('Start');
  searchShape = 'custom';
  $('start-run-map').disabled = $('edit-path').disabled = true;
  let route;
  try {
    route = routeVariant(track,target,$('pattern').value);
  } catch (error) {
    $('remix-info').textContent = error.message;
    $('remix-info').classList.add('invalid');
    options = [];
    overlay.clearLayers();
    const original = L.polyline(source.points,{color:'#855421',dashArray:'5 7'}).addTo(overlay);
    map.fitBounds(original.getBounds(),{padding:[25,25],maxZoom:17,animate:false});
    $('routes').replaceChildren();
    $('status').textContent = 'Showing the original track.';
    return;
  }
  const note = variantNote(route);
  const actual = lengthOf(route.points);
  $('remix-info').classList.remove('invalid');
  $('remix-info').textContent = note;
  $('start-run-map').disabled = $('edit-path').disabled = false;
  $('status').textContent = 'Based on ' + label;
  const direction = $('reverse').checked ? 'Reverse · ' : '';
  options = [{
    name:direction + route.style + ' · ' + label, shape:'custom',kind:'Built run',
    points:route.points,turn:route.turn,credit:note,fromStart:0,distance:actual
  }];
  render();
}
