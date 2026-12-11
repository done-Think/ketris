export interface InspectionContractRouteContext {
  params: Promise<{ id: string }>
}

export interface InspectionRouteContext {
  params: Promise<{ id: string }>
}

export interface InspectionItemRouteContext {
  params: Promise<{ id: string; itemId: string }>
}

export interface InspectionPhotoRouteContext {
  params: Promise<{ id: string; itemId: string; photoId: string }>
}
