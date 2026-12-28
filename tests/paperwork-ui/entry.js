import React from 'react';
import {createRoot} from 'react-dom/client';
import * as antd from 'antd';
import * as antdIcons from '@ant-design/icons';
import dayjs from 'dayjs';
window.fixtureLibs={React,antd,antdIcons,dayjs};
window.fixtureRender = (value,container) => {
 const root=createRoot(container);
 root.render(React.createElement(antd.ConfigProvider,{theme:{token:{colorPrimary:'#1c2d58',borderRadius:6}}},value));
 return root;
};
