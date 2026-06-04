// 返回当前加载项所在目录（去掉 URL 最后一段）。
function GetUrlPath() {
  let e = document.location.toString();
  e = decodeURI(e);
  if (e.indexOf('/') !== -1) {
    e = e.substring(0, e.lastIndexOf('/'));
  }
  return e;
}
