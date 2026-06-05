/*
 * WPS 文字 加载项入口脚本（WPS JSSDK）。
 * WPS 在加载本加载项时执行此脚本，并通过 ribbon.xml 中声明的回调名调用这里的函数。
 * 点击功能区按钮后，打开 taskpane.html 作为任务窗格；窗格内的应用通过
 * window.Application（WPS JSAPI）读写文档（见 src/adapters/wps.js）。
 *
 * 说明：WPS 各版本的加载项装载方式略有差异，若回调未触发请对照所用 WPS 版本的
 * 「WPS 加载项 JSSDK」官方文档调整。
 */

// 计算当前脚本所在目录，便于定位同目录下的 taskpane.html。
function getUrlPath() {
  if (typeof window !== 'undefined' && window.location && window.location.href) {
    const href = window.location.href;
    return href.substring(0, href.lastIndexOf('/') + 1);
  }
  return './';
}

// 功能区加载完成回调，缓存 ribbonUI 以便后续刷新按钮状态。
function ribbonOnLoad(ribbonUI) {
  window.ribbonUI = ribbonUI;
  return true;
}

// 返回按钮图标（相对本加载项目录）。
function getImage() {
  return 'assets/icon-32.png';
}

// 点击按钮：创建并显示任务窗格。
function onShowTaskpane() {
  try {
    const url = getUrlPath() + 'taskpane.html';
    // wps 全局对象由 WPS 注入；CreateTaskPane 创建一个嵌入窗格。
    const taskpane = wps.CreateTaskPane(url);
    taskpane.Visible = true;
  } catch (e) {
    if (typeof wps !== 'undefined' && wps.Alert) wps.Alert('打开任务窗格失败：' + e.message);
  }
  return true;
}

// 将回调暴露到全局，供 ribbon.xml 引用。
if (typeof window !== 'undefined') {
  window.ribbonOnLoad = ribbonOnLoad;
  window.getImage = getImage;
  window.onShowTaskpane = onShowTaskpane;
}
