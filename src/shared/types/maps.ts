export interface MapLayer {
  id: string
  name: string
  color: string
  visible: boolean
  isSecret?: boolean
}

export interface MapPin {
  id: string
  /** Pixel X coordinate in image space (0..width) */
  x: number
  /** Pixel Y coordinate in image space (0..height, Leaflet CRS.Simple lat) */
  y: number
  label: string
  /** Optional vault-relative path to a wiki/ markdown entry */
  linkedFilePath?: string
  layerId: string
  /** Built-in icon id (e.g. "castle", "cave", "house") or "custom:<iconId>" */
  iconId?: string
  notes?: string
}

export interface CustomMapIcon {
  id: string
  name: string
  /** Vault-relative path in /assets (e.g. "/assets/dragon-marker.png") */
  imagePath: string
}

export interface CustomIconSet {
  id: string
  name: string
  icons: CustomMapIcon[]
  created: string
}

export interface MapScaleCalibration {
  /** Number of pixels corresponding to 1 unit of real-world distance */
  pixelsPerUnit: number
  /** Unit label, e.g. "miles", "km", "leagues", "days' march" */
  unit: string
}

export interface MapRoute {
  id: string
  name: string
  points: Array<{ x: number; y: number }>
  layerId: string
  color: string
  dashed?: boolean
  notes?: string
}

export interface MapDefinition {
  id: string
  name: string
  /** Vault-relative image path inside /assets, e.g. "/assets/northern-reaches.png" */
  imagePath: string
  width: number
  height: number
  layers: MapLayer[]
  pins: MapPin[]
  routes?: MapRoute[]
  scale?: MapScaleCalibration
  updated: string
}

export interface VaultMapsFile {
  maps: MapDefinition[]
  iconSets?: CustomIconSet[]
}

export const DEFAULT_MAP_LAYERS: MapLayer[] = [
  {
    id: 'political',
    name: 'Political & Settlements',
    color: '#C88A2B',
    visible: true
  },
  {
    id: 'landmarks',
    name: 'Landmarks & Lore',
    color: '#2E7D5B',
    visible: true
  },
  {
    id: 'routes',
    name: 'Travel Routes',
    color: '#2B6CB0',
    visible: true
  },
  {
    id: 'secrets',
    name: 'Secrets / DM-Only',
    color: '#7C3A5E',
    visible: true,
    isSecret: true
  }
]
