// Classic worker. No camera access here. Only one video frame in flight.
// The loader and model come from this same app, including in the packed file.
let detector,portrait,hair
onmessage=async({data:{files,frame,time,preview,mode,want}})=>{
  try{
    if(files){
      // In file: mode an opaque origin cannot fetch a second blob URL
      // created by the document. Mint those URLs inside this worker.
      for(const key in files)if(files[key] instanceof Blob)files[key]=URL.createObjectURL(files[key])
      importScripts(files.bundle)
      // A second candidate is enough to reject group portraits. Keep
      // the original single-face VIDEO protocol for the live mirror.
      portrait=mode==='IMAGE'
      detector=await Vision.FaceLandmarker.createFromOptions({
        wasmLoaderPath:files.loader,wasmBinaryPath:files.wasm
      },{
        baseOptions:{modelAssetPath:files.model,delegate:'CPU'},
        runningMode:portrait?'IMAGE':'VIDEO',numFaces:portrait?2:1,
        outputFaceBlendshapes:true,outputFacialTransformationMatrixes:true
      })
      if(files.hair)hair=await Vision.ImageSegmenter.createFromOptions({
        wasmLoaderPath:files.loader,wasmBinaryPath:files.wasm
      },{baseOptions:{modelAssetPath:files.hair,delegate:'CPU'},runningMode:'IMAGE',outputCategoryMask:true,outputConfidenceMasks:false})
      postMessage({ready:true})
      return
    }
    if(want==='hair'){
      const out=hair.segment(frame),m=out.categoryMask,mask={width:m.width,height:m.height,data:m.getAsUint8Array().slice()}
      out.close?.();postMessage({mask});return
    }
    const result=portrait?detector.detect(frame):detector.detectForVideo(frame,time)
    if(preview)postMessage({result,time,preview:frame},[frame])
    else postMessage({result,time})
  }catch(error){
    postMessage({error:String(error)})
  }finally{frame?.close()}
}
