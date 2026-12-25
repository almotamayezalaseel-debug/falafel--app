/* V57 live delivery-fee preview. */
(function(root,doc){
 'use strict';
 function bind(){
  const input=doc.getElementById('r7-order-delivery-fee'),output=doc.getElementById('r7-order-delivery-fee-preview-value'),panel=doc.getElementById('r7-order-delivery-fee-preview');
  if(!input||!output||input.dataset.v57PreviewBound==='1')return false;
  input.dataset.v57PreviewBound='1';
  const update=()=>{const raw=String(input.value??'').trim(),number=raw===''?0:Number(raw),value=Number.isFinite(number)?Math.max(0,Math.min(100000,Math.trunc(number))):0;output.textContent=String(value);output.dataset.value=String(value);if(panel)panel.dataset.value=String(value);};
  input.addEventListener('input',update,{passive:true});input.addEventListener('change',update);input.addEventListener('keyup',update);update();
  root.updateDeliveryFeePreviewV57=update;return true;
 }
 if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',bind,{once:true});else bind();
 root.addEventListener('load',bind);
})(window,document);