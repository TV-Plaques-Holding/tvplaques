import {getAutocompleteOptions} from "./plaques";
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import Divider from '@mui/material/Divider';
import ListItemText from '@mui/material/ListItemText';
import ListItemAvatar from '@mui/material/ListItemAvatar';
import Avatar from '@mui/material/Avatar';
import Typography from '@mui/material/Typography';
import { Autocomplete, TextField, IconButton, Stack, Fab, Box } from "@mui/material";
import SearchIcon from '@mui/icons-material/Search';
import { useDispatch, useSelector } from 'react-redux'
import HomeIcon from '@mui/icons-material/Home';
import { useNavigate } from 'react-router-dom';
import useKeypress from 'react-use-keypress';
import ViewModuleIcon from '@mui/icons-material/ViewModule';
import axios from 'axios';
import React, { useEffect } from 'react';
import {NUM_ROWS} from "./plaques";
import {CARD_HEIGHT, CARD_WIDTH, CARD_MARGIN, W_CARD_HEIGHT, W_CARD_MARGIN, W_CARD_WIDTH} from './SVGPlaqueCard';
import {MARGIN_PIXELS} from './SVGPlaqueView';
import Button from '@mui/material/Button';
import ButtonGroup from '@mui/material/ButtonGroup';
import BlockIcon from '@mui/icons-material/Block';
import "./search.css";

export default function SearchPage() {
    const results=useSelector((state)=>state.searchResults);
    const plaquesOnFile=useSelector((state)=>state.plaquesOnFile);
    const term=useSelector((state)=>state.searchTerm);
  const highlightPlaque = useSelector((state) => state.highlightPlaque);
  const emptyResults=useSelector((state)=>state.emptySearchResults);
    const navigate = useNavigate();

  const dispatch = useDispatch();

  function handleResize() {
  
    const singleRowHeight=window.screen.height - 20;
    const singleRowScale=singleRowHeight/W_CARD_HEIGHT;
    const singleRowPicWidth=Math.floor(W_CARD_WIDTH*singleRowScale);
    const singleRowImagesPerRow = Math.floor(window.screen.width/ (singleRowPicWidth + 2*20));
    // const singleRowImagesPerRow =1;
  
    const highlightPlaqueHeight=Math.floor(window.screen.height*0.85)
    
    let rowHeight = Math.floor((window.screen.height-8) / 2)
    let scale = rowHeight / CARD_HEIGHT;
    let picWidth = Math.floor(CARD_WIDTH * scale);
    let picsPerCol = Math.floor(window.screen.width/ (picWidth + 2*12));
    let colWidth = Math.floor(window.screen.width / picsPerCol);
  
    dispatch({
      type: 'setWinSize',
      payload: { picsPerCol, rowHeight,singleRowImagesPerRow,singleRowHeight, colWidth, highlightPlaqueHeight }
    });
  
  }  
  
  useEffect(() => {
  const fetchData=async ()=> {
      const res=await axios.get('./plaques.json');
    
      if (res.statusText=="OK") {
        console.log(`loading ${res.data.length} plaques from plaques.json. last five are\n`, 
          // res.data
          res.data.slice(res.data.length-5)
        );

        dispatch({type:"remoteLoadAllPlaques", payload:res.data});
      }
    };
    
    new Promise((resolve)=>{
      handleResize();
      setTimeout(resolve, 1000);
    }).then(fetchData)
    .catch(error => {
      console.log('error during initialization', error);
    }).finally(()=>{
      dispatch({type:"initDone"});
    })

    }, [])
    
    

useKeypress(["qwerty"], (event) => {
  if (event.altKey) {
  if (event.key=="q") {
    dispatch({type:'setTV', payload:{location:"DTT", plaqueTypes:["mmb","wmmb","ayw",], mmbColor:"old"}});
    navigate("/dttmmbtv");
    } else if (event.key=="w") {
          dispatch({type:'setTV', payload:{location:"DTT", plaqueTypes:["rebirth","wrebirth",], mmbColor:"old"}});

    navigate("/dttrebirthtv");
    }
    
    
  }
});

    const avatarProps={ width: 96, height: 96 };
    let list=[];
    let combo=[];
    for (let i=0; i<results.length;i++) {
      let avatar=null;
      switch (results[i].type) {
        case 'mmb':
          avatar=<Avatar src="/mmbSearchResult.png" sx={avatarProps} />;
          break;
        case 'rebirth':
          avatar=<Avatar src="/rebirthSearchResult.png" sx={avatarProps} />;
          break;
        case 'ayw':
          avatar=<Avatar src="/aywSearchResult.png" sx={avatarProps} />;
          break;
        case 'wmmb':
          avatar=<Avatar src="/wmmbSearchResult.png" sx={avatarProps} />;
          break;
          case 'pre49':
                    avatar=<Avatar src="/pre49SearchResult.png" sx={avatarProps} />;
          break;
      }

      let expireText;
      if (results[i].expiryDate != "Permanent") {
        expireText=`Expires on ${results[i].expiryDate}`;
      } else {
        expireText="Permanent"
      }

        const item=<ListItem alignItems="flex-start">
        <ListItemAvatar sx={{marginRight: "20px"}}>
          {avatar}
        </ListItemAvatar>
        <ListItemText
          primary={
            <div>
          <Typography variant="h3">{results[i].beneficiary}</Typography>
          <Typography variant="h4">{results[i].sponsor}</Typography>
          </div>
        }
          secondary={
            <div>
          <Typography variant="h5">{`Requested on ${results[i].requestDate}`}<br/>{expireText}<br/>{results[i].locations.join(',')}</Typography>
          </div>
        }
        />
      </ListItem>

      combo.push(item);

      if (combo.length==4) {
        const listItem=<Stack direction="row">
          {combo}
        </Stack>;

      if (list.length) {
        list.push(<Divider variant="inset" component="li" />);
      }

      list.push(listItem);

        combo=[];
      }


    }

    // create a list item from remaining items in the combo.
    if (combo.length>0) {
      const listItem=<Stack direction="row">
            {combo}
          </Stack>;

      if (list.length) {
        list.push(<Divider variant="inset" component="li" />);
      }

      list.push(listItem);
    }
    
    if (emptyResults) {
    	list.push(<><div style={{marginTop: "9%", display: "block", textAlign: "center" }}>
    	<div ><BlockIcon sx={{ fontSize: 64, color: "orange" }}/></div><br/>
    	<Typography variant="h4">Search found no results</Typography>
    	</div></>);
    }
    
    let searchBarPosition={
      position:"absolute",
      top: "35%",
      left: "19%",
      width: "62%"
    },
    autocompletePosition={
      position:"relative",
      top: "0px",
      left: "0px"
    }, searchButtonPosition={
      position:"relative",
      top: "0px",
      right: "-5px"
    };
    let hint=<div style={{
      position:"relative",
      top: "20px",
      left: "0px",
      textAlign: "center"
    }}><Typography variant="h4" >
      Use Ctrl+Shift+Space to switch between input languages on Plaque TV.
    </Typography>
    </div>
    const templeButtons=[<Button key="one" variant="contained" size="large" onClick={()=>{dispatch({type:'setTV', payload:{location:"DTT", plaqueTypes:["mmb","wmmb","ayw",], mmbColor:"old"}});
    navigate("/dttmmbtv")}} accessKey="q" style={{whiteSpace: "nowrap"}}>DTT MMB</Button>,<Button size="large" variant="contained" onClick={()=>{          dispatch({type:'setTV', payload:{location:"DTT", plaqueTypes:["rebirth","wrebirth",], mmbColor:"old"}});
    navigate("/dttrebirthtv")}} style={{whiteSpace: "nowrap"}}>DTT Rebirth</Button>,<Button size="large" variant="contained" onClick=
    {()=>{          dispatch({type:'setTV', payload:{location:"WMT", plaqueTypes:["mmb","wmmb","ayw",], mmbColor:"new"}});
    navigate("/wmtmmbtv")}} style={{whiteSpace: "nowrap"}}>WMT MMB</Button>,<Button size="large" variant="contained" onClick=
    {()=>{          dispatch({type:'setTV', payload:{location:"WMT", plaqueTypes:["rebirth","wrebirth",], mmbColor:"old"}});
    navigate("/wmtrebirthtv")}} style={{whiteSpace: "nowrap"}}>WMT Rebirth</Button>,<Button key="one" variant="contained" size="large" onClick={()=>{dispatch({type:'setTV', payload:{location:"GF", plaqueTypes:["mmb","wmmb","ayw",], mmbColor:"old"}});
    navigate("/gfmmbtv")}} accessKey="q" style={{whiteSpace: "nowrap"}}>GF MMB</Button>,<Button size="large" variant="contained" onClick={()=>{          dispatch({type:'setTV', payload:{location:"GF", plaqueTypes:["rebirth","wrebirth",], mmbColor:"old"}});
    navigate("/gfrebirthtv")}} style={{whiteSpace: "nowrap"}}>GF Rebirth</Button>,];
let plaquesAtTemple=<div style={{
      position:"absolute",
      bottom: "20%",
        left: "50%",
  transform: "translateX(-50%)",
    }}><Stack direction="horizontal" gap={4}>
        {templeButtons}
      </Stack></div>;
      
    if (list.length>0) {
      searchBarPosition={
        position:"relative",
        left: "19%",
        top: "150px",
        width: "62%",
        marginBottom: "250px"
      };
      hint=<></>
      plaquesAtTemple=<></>
    }

    let options=getAutocompleteOptions(plaquesOnFile);

    if (term) {
      options=[term, ...options];
    }

let viewGalleryButton=<></>;
if (results.filter(p=>["mmb", "rebirth", "wrebirth", "wmmb", "ayw"].includes(p.type)).length) {
viewGalleryButton=   <Fab color="success" sx={{
  position: 'fixed',
  bottom: "50px",
  right: "50px",
}} onClick={()=>{
  dispatch({ type: 'showSearchResult', payload: "" });
  navigate("/search-gallery-view");
}}>
  <ViewModuleIcon />
</Fab>
}

    return <div >
      <div>
    <Autocomplete
    // multiple
    autoHighlight
    
    handleHomeEndKeys={false}
    options={options}
    defaultValue={term}
    renderInput={(params) => (
      <Stack style={searchBarPosition}>
      <Stack direction="row" >
      <TextField
        {...params}
        autoFocus
        variant="filled"
        InputProps={{ style: { fontSize: 45 } }}
        sx={{ ml: 2, flex: 1, mt: 2,
          maxWidth: "91%", 
          display:"inline-block",
          fontSize:"25px",
          ...autocompletePosition
           }}
        label="Plaque Search"
        placeholder="Beneficiary or Sponsor's Name"
        
      />
  <IconButton aria-label="search" sx={{display:"inline-block", mt: 2,
    ...searchButtonPosition
  }}
  onClick={()=>dispatch({type: "search"})}>
<SearchIcon  />
</IconButton>

  </Stack>
  
    {hint}
    </Stack>
    )}
    onChange={(event, value) => {
      dispatch({ type: 'updateSearchTerm', payload: value });
      setTimeout(()=>dispatch({type: "search"}), 500);
    }}
    onInputChange={(event,value)=>
      dispatch({ type: 'updateSearchTerm', payload: value })
    }
    freeSolo
  />      
</div>
<Box class="search-result-box"> 
  <List sx={{ width: '100%', bgcolor: 'background.paper' }} >
      {list}
    </List>
    </Box>
        {plaquesAtTemple}
 {viewGalleryButton}
  </div>
}