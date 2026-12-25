// A dry cut can now be lower than the harbour. Classify by coastline.
export function offshore(x,z){
  if(x>=-1610&&x<=-1010&&z>=-470&&z<=190)return false
  if(x>=1010&&x<=1670&&z>=-510&&z<=210)return false
  return Math.abs(x)>832||Math.abs(z)<72||z>820||z< -1236
}
