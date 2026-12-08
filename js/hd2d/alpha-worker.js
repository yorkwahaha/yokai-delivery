// Same 32×32 margin contract as the official Canvas loader, off the frame thread.
self.onmessage = ({data:{id,bitmap,clip}}) => {
  try {
    if(clip){
      const {width:w,height:h}=bitmap;
      let accepted=w===2048 && h===clip.rows*256;
      if(accepted){
        const g=new OffscreenCanvas(w/4,h/4).getContext('2d',{willReadFrequently:true});
        // Destination pixel centers sample source (4*x+.5,4*y+.5), exactly the
        // original validator's stride. Nearest filtering preserves alpha thresholds.
        g.imageSmoothingEnabled=false;g.drawImage(bitmap,.375,.375,w/4,h/4);
        const {data}=g.getImageData(0,0,w/4,h/4);
        for(let f=0;f<clip.frames && accepted;f++){
          const x=f%8*64,y=Math.floor(f/8)*64;
          let visible=0;
          for(let j=y;j<y+64 && visible<16;j++)for(let i=x;i<x+64;i++)
            if(data[(j*(w/4)+i)*4+3]>32)visible++;
          accepted=visible>=16;
        }
      }
      self.postMessage({id,accepted});return;
    }
    const g=new OffscreenCanvas(32,32).getContext('2d',{willReadFrequently:true});
    g.drawImage(bitmap,0,0,32,32);
    const data=g.getImageData(0,0,32,32).data;
    let corners=0,border=0,total=0;
    for(let y=0;y<32;y++)for(let x=0;x<32;x++){
      const a=data[(y*32+x)*4+3];
      if((x<3||x>28)&&(y<3||y>28)&&a>220)corners++;
      if(x<2||x>29||y<2||y>29){total++;if(a>180)border++;}
    }
    self.postMessage({id,accepted:corners<=18 && border<=total*.55});
  } catch (error) {
    self.postMessage({id,error:error.message});
  } finally {bitmap?.close();}
};
