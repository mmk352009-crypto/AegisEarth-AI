export interface PlaceSuggestion {
  id: string;
  name: string;
  displayName: string;
  lat: number;
  lon: number;
  zoom: number;
  country: string;
  placeType?: 'state' | 'district' | 'city' | 'locality' | 'street';
}

export const GLOBAL_GAZETTEER: PlaceSuggestion[] = [
  // States & UTs
  { id: 'st-tn', name: 'Tamil Nadu', displayName: 'Tamil Nadu, India', lat: 11.1271, lon: 78.6569, zoom: 7, country: 'India', placeType: 'state' },
  { id: 'st-od', name: 'Odisha', displayName: 'Odisha, India', lat: 20.9517, lon: 85.0985, zoom: 7, country: 'India', placeType: 'state' },
  { id: 'st-kl', name: 'Kerala', displayName: 'Kerala, India', lat: 10.8505, lon: 76.2711, zoom: 7, country: 'India', placeType: 'state' },
  { id: 'st-ka', name: 'Karnataka', displayName: 'Karnataka, India', lat: 15.3173, lon: 75.7139, zoom: 7, country: 'India', placeType: 'state' },
  { id: 'st-ap', name: 'Andhra Pradesh', displayName: 'Andhra Pradesh, India', lat: 15.9129, lon: 79.74, zoom: 7, country: 'India', placeType: 'state' },
  { id: 'st-mh', name: 'Maharashtra', displayName: 'Maharashtra, India', lat: 19.7515, lon: 75.7139, zoom: 7, country: 'India', placeType: 'state' },

  // Major Tamil Nadu Cities, Districts & Popular Localities (all 38 districts covered)
  { id: 'tn-chennai', name: 'Chennai', displayName: 'Chennai, Tamil Nadu, India', lat: 13.0827, lon: 80.2707, zoom: 12, country: 'India', placeType: 'city' },
  { id: 'tn-annanagar', name: 'Anna Nagar', displayName: 'Anna Nagar, Chennai, Tamil Nadu, India', lat: 13.085, lon: 80.2101, zoom: 15, country: 'India', placeType: 'locality' },
  { id: 'tn-tnagar', name: 'T. Nagar', displayName: 'T. Nagar, Chennai, Tamil Nadu, India', lat: 13.0418, lon: 80.2341, zoom: 15, country: 'India', placeType: 'locality' },
  { id: 'tn-marina', name: 'Marina Beach', displayName: 'Marina Beach, Chennai, Tamil Nadu, India', lat: 13.05, lon: 80.2824, zoom: 15, country: 'India', placeType: 'locality' },
  { id: 'tn-velachery', name: 'Velachery', displayName: 'Velachery, Chennai, Tamil Nadu, India', lat: 12.9815, lon: 80.218, zoom: 15, country: 'India', placeType: 'locality' },
  { id: 'tn-adyar', name: 'Adyar', displayName: 'Adyar, Chennai, Tamil Nadu, India', lat: 13.0012, lon: 80.2565, zoom: 15, country: 'India', placeType: 'locality' },
  { id: 'tn-coimbatore', name: 'Coimbatore', displayName: 'Coimbatore, Tamil Nadu, India', lat: 11.0168, lon: 76.9558, zoom: 12, country: 'India', placeType: 'city' },
  { id: 'tn-rspuram', name: 'RS Puram', displayName: 'RS Puram, Coimbatore, Tamil Nadu, India', lat: 11.0086, lon: 76.951, zoom: 15, country: 'India', placeType: 'locality' },
  { id: 'tn-gandhipuram', name: 'Gandhipuram', displayName: 'Gandhipuram, Coimbatore, Tamil Nadu, India', lat: 11.0183, lon: 76.9683, zoom: 15, country: 'India', placeType: 'locality' },
  { id: 'tn-madurai', name: 'Madurai', displayName: 'Madurai, Tamil Nadu, India', lat: 9.9252, lon: 78.1198, zoom: 12, country: 'India', placeType: 'city' },
  { id: 'tn-trichy', name: 'Tiruchirappalli', displayName: 'Tiruchirappalli (Trichy), Tamil Nadu, India', lat: 10.7905, lon: 78.7047, zoom: 12, country: 'India', placeType: 'city' },
  { id: 'tn-salem', name: 'Salem', displayName: 'Salem, Tamil Nadu, India', lat: 11.6643, lon: 78.146, zoom: 12, country: 'India', placeType: 'city' },
  { id: 'tn-tirunelveli', name: 'Tirunelveli', displayName: 'Tirunelveli, Tamil Nadu, India', lat: 8.7139, lon: 77.7567, zoom: 11, country: 'India', placeType: 'district' },
  { id: 'tn-erode', name: 'Erode', displayName: 'Erode, Tamil Nadu, India', lat: 11.341, lon: 77.7172, zoom: 12, country: 'India', placeType: 'city' },
  { id: 'tn-vellore', name: 'Vellore', displayName: 'Vellore, Tamil Nadu, India', lat: 12.9165, lon: 79.1325, zoom: 12, country: 'India', placeType: 'city' },
  { id: 'tn-thoothukudi', name: 'Thoothukudi', displayName: 'Thoothukudi (Tuticorin), Tamil Nadu, India', lat: 8.7642, lon: 78.1348, zoom: 12, country: 'India', placeType: 'city' },
  { id: 'tn-thanjavur', name: 'Thanjavur', displayName: 'Thanjavur, Tamil Nadu, India', lat: 10.787, lon: 79.1378, zoom: 11, country: 'India', placeType: 'district' },
  { id: 'tn-tiruppur', name: 'Tiruppur', displayName: 'Tiruppur, Tamil Nadu, India', lat: 11.1085, lon: 77.3411, zoom: 12, country: 'India', placeType: 'city' },
  { id: 'tn-chengalpattu', name: 'Chengalpattu', displayName: 'Chengalpattu District, Tamil Nadu, India', lat: 12.6921, lon: 79.976, zoom: 10, country: 'India', placeType: 'district' },
  { id: 'tn-tiruvallur', name: 'Tiruvallur', displayName: 'Tiruvallur District, Tamil Nadu, India', lat: 13.1436, lon: 79.9089, zoom: 10, country: 'India', placeType: 'district' },
  { id: 'tn-kancheepuram', name: 'Kancheepuram', displayName: 'Kancheepuram District, Tamil Nadu, India', lat: 12.8342, lon: 79.7036, zoom: 10, country: 'India', placeType: 'district' },
  { id: 'tn-ranipet', name: 'Ranipet', displayName: 'Ranipet District, Tamil Nadu, India', lat: 12.927, lon: 79.333, zoom: 10, country: 'India', placeType: 'district' },
  { id: 'tn-tirupathur', name: 'Tirupathur', displayName: 'Tirupathur District, Tamil Nadu, India', lat: 12.4966, lon: 78.573, zoom: 10, country: 'India', placeType: 'district' },
  { id: 'tn-tiruvannamalai', name: 'Tiruvannamalai', displayName: 'Tiruvannamalai District, Tamil Nadu, India', lat: 12.2253, lon: 79.0747, zoom: 10, country: 'India', placeType: 'district' },
  { id: 'tn-viluppuram', name: 'Viluppuram', displayName: 'Viluppuram District, Tamil Nadu, India', lat: 11.9401, lon: 79.4861, zoom: 10, country: 'India', placeType: 'district' },
  { id: 'tn-kallakurichi', name: 'Kallakurichi', displayName: 'Kallakurichi District, Tamil Nadu, India', lat: 11.7383, lon: 78.9597, zoom: 10, country: 'India', placeType: 'district' },
  { id: 'tn-cuddalore', name: 'Cuddalore', displayName: 'Cuddalore District, Tamil Nadu, India', lat: 11.748, lon: 79.7714, zoom: 10, country: 'India', placeType: 'district' },
  { id: 'tn-dharmapuri', name: 'Dharmapuri', displayName: 'Dharmapuri District, Tamil Nadu, India', lat: 12.1211, lon: 78.1582, zoom: 10, country: 'India', placeType: 'district' },
  { id: 'tn-krishnagiri', name: 'Krishnagiri', displayName: 'Krishnagiri District, Tamil Nadu, India', lat: 12.5186, lon: 78.2137, zoom: 10, country: 'India', placeType: 'district' },
  { id: 'tn-namakkal', name: 'Namakkal', displayName: 'Namakkal District, Tamil Nadu, India', lat: 11.2189, lon: 78.1674, zoom: 10, country: 'India', placeType: 'district' },
  { id: 'tn-nilgiris', name: 'Nilgiris', displayName: 'The Nilgiris (Ooty), Tamil Nadu, India', lat: 11.4102, lon: 76.695, zoom: 10, country: 'India', placeType: 'district' },
  { id: 'tn-karur', name: 'Karur', displayName: 'Karur District, Tamil Nadu, India', lat: 10.9601, lon: 78.0766, zoom: 10, country: 'India', placeType: 'district' },
  { id: 'tn-perambalur', name: 'Perambalur', displayName: 'Perambalur District, Tamil Nadu, India', lat: 11.2342, lon: 78.8807, zoom: 10, country: 'India', placeType: 'district' },
  { id: 'tn-ariyalur', name: 'Ariyalur', displayName: 'Ariyalur District, Tamil Nadu, India', lat: 11.1401, lon: 79.0786, zoom: 10, country: 'India', placeType: 'district' },
  { id: 'tn-tiruvarur', name: 'Tiruvarur', displayName: 'Tiruvarur District, Tamil Nadu, India', lat: 10.7727, lon: 79.6368, zoom: 10, country: 'India', placeType: 'district' },
  { id: 'tn-nagapattinam', name: 'Nagapattinam', displayName: 'Nagapattinam District, Tamil Nadu, India', lat: 10.7672, lon: 79.8449, zoom: 10, country: 'India', placeType: 'district' },
  { id: 'tn-mayiladuthurai', name: 'Mayiladuthurai', displayName: 'Mayiladuthurai District, Tamil Nadu, India', lat: 11.1018, lon: 79.6524, zoom: 10, country: 'India', placeType: 'district' },
  { id: 'tn-pudukkottai', name: 'Pudukkottai', displayName: 'Pudukkottai District, Tamil Nadu, India', lat: 10.3797, lon: 78.8208, zoom: 10, country: 'India', placeType: 'district' },
  { id: 'tn-sivaganga', name: 'Sivaganga', displayName: 'Sivaganga District, Tamil Nadu, India', lat: 9.8433, lon: 78.4809, zoom: 10, country: 'India', placeType: 'district' },
  { id: 'tn-theni', name: 'Theni', displayName: 'Theni District, Tamil Nadu, India', lat: 10.0104, lon: 77.4768, zoom: 10, country: 'India', placeType: 'district' },
  { id: 'tn-dindigul', name: 'Dindigul', displayName: 'Dindigul District, Tamil Nadu, India', lat: 10.3673, lon: 77.9803, zoom: 10, country: 'India', placeType: 'district' },
  { id: 'tn-ramanathapuram', name: 'Ramanathapuram', displayName: 'Ramanathapuram District, Tamil Nadu, India', lat: 9.3639, lon: 78.8395, zoom: 10, country: 'India', placeType: 'district' },
  { id: 'tn-virudhunagar', name: 'Virudhunagar', displayName: 'Virudhunagar District, Tamil Nadu, India', lat: 9.568, lon: 77.9624, zoom: 10, country: 'India', placeType: 'district' },
  { id: 'tn-tenkasi', name: 'Tenkasi', displayName: 'Tenkasi District, Tamil Nadu, India', lat: 8.9591, lon: 77.3152, zoom: 10, country: 'India', placeType: 'district' },
  { id: 'tn-kanniyakumari', name: 'Kanniyakumari', displayName: 'Kanniyakumari (Nagercoil), Tamil Nadu, India', lat: 8.0883, lon: 77.5385, zoom: 10, country: 'India', placeType: 'district' },

  // Other Major Indian Cities & Global Cities
  { id: 'puri', name: 'Puri', displayName: 'Puri, Odisha, India', lat: 19.8115, lon: 85.8315, zoom: 13, country: 'India', placeType: 'city' },
  { id: 'konark', name: 'Konark', displayName: 'Konark, Odisha, India', lat: 19.8876, lon: 86.0945, zoom: 13, country: 'India', placeType: 'city' },
  { id: 'bhubaneswar', name: 'Bhubaneswar', displayName: 'Bhubaneswar, Odisha, India', lat: 20.2961, lon: 85.8245, zoom: 12, country: 'India', placeType: 'city' },
  { id: 'mumbai', name: 'Mumbai', displayName: 'Mumbai, Maharashtra, India', lat: 19.076, lon: 72.8777, zoom: 12, country: 'India', placeType: 'city' },
  { id: 'delhi', name: 'Delhi', displayName: 'New Delhi, Delhi, India', lat: 28.6139, lon: 77.209, zoom: 12, country: 'India', placeType: 'city' },
  { id: 'kolkata', name: 'Kolkata', displayName: 'Kolkata, West Bengal, India', lat: 22.5726, lon: 88.3639, zoom: 12, country: 'India', placeType: 'city' },
  { id: 'bengaluru', name: 'Bengaluru', displayName: 'Bengaluru, Karnataka, India', lat: 12.9716, lon: 77.5946, zoom: 12, country: 'India', placeType: 'city' },
  { id: 'hyderabad', name: 'Hyderabad', displayName: 'Hyderabad, Telangana, India', lat: 17.385, lon: 78.4867, zoom: 12, country: 'India', placeType: 'city' },
  { id: 'kochi', name: 'Kochi', displayName: 'Kochi, Kerala, India', lat: 9.9312, lon: 76.2673, zoom: 12, country: 'India', placeType: 'city' },
  { id: 'visakhapatnam', name: 'Visakhapatnam', displayName: 'Visakhapatnam, Andhra Pradesh, India', lat: 17.6868, lon: 83.2185, zoom: 12, country: 'India', placeType: 'city' },
  { id: 'guwahati', name: 'Guwahati', displayName: 'Guwahati, Assam, India', lat: 26.1445, lon: 91.7362, zoom: 12, country: 'India', placeType: 'city' },
  { id: 'patna', name: 'Patna', displayName: 'Patna, Bihar, India', lat: 25.5941, lon: 85.1376, zoom: 12, country: 'India', placeType: 'city' },
  { id: 'puducherry', name: 'Puducherry', displayName: 'Puducherry, India', lat: 11.9416, lon: 79.8083, zoom: 13, country: 'India', placeType: 'city' },
  { id: 'new-york', name: 'New York', displayName: 'New York City, United States', lat: 40.7128, lon: -74.006, zoom: 12, country: 'United States', placeType: 'city' },
  { id: 'london', name: 'London', displayName: 'London, United Kingdom', lat: 51.5074, lon: -0.1278, zoom: 12, country: 'United Kingdom', placeType: 'city' },
  { id: 'tokyo', name: 'Tokyo', displayName: 'Tokyo, Japan', lat: 35.6762, lon: 139.6503, zoom: 12, country: 'Japan', placeType: 'city' },
];

export function searchLocalPlaces(query: string): PlaceSuggestion[] {
  const q = query.trim().toLowerCase();
  if (!q) {
    // Helpful curated India & Tamil Nadu suggestions when box is focused empty
    return GLOBAL_GAZETTEER.filter((p) =>
      ['st-tn', 'tn-chennai', 'tn-coimbatore', 'tn-madurai', 'tn-trichy', 'tn-salem', 'puri', 'mumbai'].includes(p.id)
    );
  }
  const exact: PlaceSuggestion[] = [];
  const partial: PlaceSuggestion[] = [];
  for (const p of GLOBAL_GAZETTEER) {
    const n = p.name.toLowerCase();
    const d = p.displayName.toLowerCase();
    if (n === q || n.startsWith(q)) {
      exact.push(p);
    } else if (n.includes(q) || d.includes(q)) {
      partial.push(p);
    }
  }
  return [...exact, ...partial].slice(0, 8);
}

export function findNearestLocalPlaceName(lat: number, lon: number): string {
  let best = GLOBAL_GAZETTEER[0];
  let bestDistSq = Infinity;
  for (const p of GLOBAL_GAZETTEER) {
    const dLat = p.lat - lat;
    const dLon = p.lon - lon;
    const dSq = dLat * dLat + dLon * dLon;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      best = p;
    }
  }
  if (bestDistSq < 0.35) {
    return best.displayName;
  }
  return `Location (${lat.toFixed(4)}°, ${lon.toFixed(4)}°)`;
}
